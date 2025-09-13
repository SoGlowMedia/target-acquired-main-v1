-- Security fixes - Corrected migration that handles existing policies

-- 1. Fix integrations table RLS policy conflict (already done)
-- The previous migration already removed the restrictive policy

-- 2. Storage bucket creation with proper error handling
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('ai-planner', 'ai-planner', false, 10485760, ARRAY['application/json', 'text/plain'])
ON CONFLICT (id) DO NOTHING;

-- Check if avatars bucket needs update
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('avatars', 'avatars', true, 2097152, ARRAY['image/jpeg', 'image/png', 'image/gif', 'image/webp'])
ON CONFLICT (id) DO UPDATE SET 
  file_size_limit = 2097152,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/gif', 'image/webp'];

-- 3. Storage RLS policies - Drop and recreate to ensure consistency
-- AI Planner bucket policies
DROP POLICY IF EXISTS "Users can upload their own AI planner files" ON storage.objects;
DROP POLICY IF EXISTS "Users can view their own AI planner files" ON storage.objects;
DROP POLICY IF EXISTS "Users can update their own AI planner files" ON storage.objects;
DROP POLICY IF EXISTS "Users can delete their own AI planner files" ON storage.objects;

CREATE POLICY "Users can upload their own AI planner files"
ON storage.objects
FOR INSERT
WITH CHECK (
  bucket_id = 'ai-planner' 
  AND auth.uid()::text = (storage.foldername(name))[1]
);

CREATE POLICY "Users can view their own AI planner files"
ON storage.objects
FOR SELECT
USING (
  bucket_id = 'ai-planner' 
  AND auth.uid()::text = (storage.foldername(name))[1]
);

CREATE POLICY "Users can update their own AI planner files"
ON storage.objects
FOR UPDATE
USING (
  bucket_id = 'ai-planner' 
  AND auth.uid()::text = (storage.foldername(name))[1]
);

CREATE POLICY "Users can delete their own AI planner files"
ON storage.objects
FOR DELETE
USING (
  bucket_id = 'ai-planner' 
  AND auth.uid()::text = (storage.foldername(name))[1]
);

-- Avatar bucket policies - Drop and recreate
DROP POLICY IF EXISTS "Anyone can view avatar images" ON storage.objects;
DROP POLICY IF EXISTS "Users can upload their own avatar" ON storage.objects;
DROP POLICY IF EXISTS "Users can update their own avatar" ON storage.objects;
DROP POLICY IF EXISTS "Users can delete their own avatar" ON storage.objects;

CREATE POLICY "Anyone can view avatar images"
ON storage.objects
FOR SELECT
USING (bucket_id = 'avatars');

CREATE POLICY "Users can upload their own avatar"
ON storage.objects
FOR INSERT
WITH CHECK (
  bucket_id = 'avatars' 
  AND auth.uid()::text = (storage.foldername(name))[1]
);

CREATE POLICY "Users can update their own avatar"
ON storage.objects
FOR UPDATE
USING (
  bucket_id = 'avatars' 
  AND auth.uid()::text = (storage.foldername(name))[1]
);

CREATE POLICY "Users can delete their own avatar"
ON storage.objects
FOR DELETE
USING (
  bucket_id = 'avatars' 
  AND auth.uid()::text = (storage.foldername(name))[1]
);

-- 4. Enhanced workspace invite security
CREATE OR REPLACE FUNCTION public.cleanup_expired_invites()
RETURNS void AS $$
BEGIN
  DELETE FROM public.workspace_invites 
  WHERE expires_at < NOW() 
  AND status = 'pending';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 5. More restrictive policies for profiles - Drop and recreate for consistency
DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
DROP POLICY IF EXISTS "Workspace members can view coworker profiles" ON public.profiles;
DROP POLICY IF EXISTS "Public usernames can be viewed (non-email)" ON public.profiles;

CREATE POLICY "Users can view own profile"
ON public.profiles
FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Workspace members can view coworker profiles"
ON public.profiles
FOR SELECT
USING (
  auth.uid() IS NOT NULL 
  AND auth.uid() != user_id 
  AND are_workspace_comembers(auth.uid(), user_id)
);

-- More restrictive public profile access - only show usernames, not full names
CREATE POLICY "Limited public username visibility"
ON public.profiles
FOR SELECT
USING (
  auth.uid() IS NOT NULL 
  AND auth.uid() != user_id 
  AND username IS NOT NULL 
  AND username !~~ '%@%'
  AND full_name IS NULL -- Only show if full_name is not set for privacy
);

-- 6. Security audit table for logging sensitive operations
CREATE TABLE IF NOT EXISTS public.security_audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id UUID,
  ip_address INET,
  user_agent TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable RLS on security audit log
ALTER TABLE public.security_audit_log ENABLE ROW LEVEL SECURITY;

-- Drop and recreate policy for consistency
DROP POLICY IF EXISTS "Service role and admins can access audit logs" ON public.security_audit_log;

CREATE POLICY "Service role and admins can access audit logs"
ON public.security_audit_log
FOR ALL
USING (
  current_setting('request.jwt.claims', true)::json->>'role' = 'service_role'
  OR is_admin(auth.uid())
);

-- 7. Security event logging function
CREATE OR REPLACE FUNCTION public.log_security_event(
  p_action TEXT,
  p_resource_type TEXT,
  p_resource_id UUID DEFAULT NULL
)
RETURNS void AS $$
BEGIN
  INSERT INTO public.security_audit_log (
    user_id,
    action,
    resource_type,
    resource_id
  ) VALUES (
    auth.uid(),
    p_action,
    p_resource_type,
    p_resource_id
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 8. Add a function to securely check subscription status that can be used by edge functions
CREATE OR REPLACE FUNCTION public.upsert_secure_subscriber(
  p_user_id UUID,
  p_email TEXT,
  p_stripe_customer_id TEXT DEFAULT NULL,
  p_subscribed BOOLEAN DEFAULT false,
  p_subscription_tier TEXT DEFAULT NULL,
  p_subscription_end TIMESTAMPTZ DEFAULT NULL,
  p_is_trial BOOLEAN DEFAULT false,
  p_trial_end_date TIMESTAMPTZ DEFAULT NULL
)
RETURNS void AS $$
BEGIN
  -- Only service role can call this function
  IF current_setting('request.jwt.claims', true)::json->>'role' != 'service_role' THEN
    RAISE EXCEPTION 'Access denied: service role required';
  END IF;

  INSERT INTO public.subscribers (
    user_id,
    email,
    stripe_customer_id,
    subscribed,
    subscription_tier,
    subscription_end,
    is_trial,
    trial_end_date,
    updated_at
  ) VALUES (
    p_user_id,
    p_email,
    p_stripe_customer_id,
    p_subscribed,
    p_subscription_tier,
    p_subscription_end,
    p_is_trial,
    p_trial_end_date,
    NOW()
  )
  ON CONFLICT (email) DO UPDATE SET
    user_id = p_user_id,
    stripe_customer_id = p_stripe_customer_id,
    subscribed = p_subscribed,
    subscription_tier = p_subscription_tier,
    subscription_end = p_subscription_end,
    is_trial = p_is_trial,
    trial_end_date = p_trial_end_date,
    updated_at = NOW();
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 9. Create a secure function to check subscription status for external calls
CREATE OR REPLACE FUNCTION public.get_secure_subscription_status(p_user_id UUID)
RETURNS TABLE(
  has_subscription BOOLEAN,
  subscription_tier TEXT,
  subscription_end TIMESTAMPTZ,
  is_trial BOOLEAN
) AS $$
BEGIN
  -- Only service role can call this function
  IF current_setting('request.jwt.claims', true)::json->>'role' != 'service_role' THEN
    RAISE EXCEPTION 'Access denied: service role required';
  END IF;

  RETURN QUERY
  SELECT 
    COALESCE(s.subscribed, false) OR COALESCE(s.admin_granted_access, false) OR (s.is_trial = true AND s.trial_end_date > NOW()),
    s.subscription_tier,
    COALESCE(s.subscription_end, s.trial_end_date),
    COALESCE(s.is_trial, false)
  FROM public.subscribers s
  WHERE s.user_id = p_user_id;
  
  -- If no record found, return default values
  IF NOT FOUND THEN
    RETURN QUERY SELECT false, NULL::TEXT, NULL::TIMESTAMPTZ, false;
  END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;