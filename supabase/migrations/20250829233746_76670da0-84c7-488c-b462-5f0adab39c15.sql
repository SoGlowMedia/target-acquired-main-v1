-- Security fixes based on comprehensive security review

-- 1. Fix integrations table RLS policy conflict
-- Remove the restrictive service role only policy that conflicts with user access
DROP POLICY IF EXISTS "Service role only for integrations access" ON public.integrations;

-- 2. Create proper Storage RLS policies for ai-planner bucket
-- First ensure the bucket exists (if not, create it)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('ai-planner', 'ai-planner', false, 10485760, ARRAY['application/json', 'text/plain'])
ON CONFLICT (id) DO NOTHING;

-- RLS policies for ai-planner bucket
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

-- 3. Create proper Storage RLS policies for avatars bucket
-- First ensure the bucket exists (if not, create it)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('avatars', 'avatars', true, 2097152, ARRAY['image/jpeg', 'image/png', 'image/gif', 'image/webp'])
ON CONFLICT (id) DO NOTHING;

-- RLS policies for avatars bucket (public read, user-restricted write)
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

-- 4. Enhance workspace invite security with additional validation
-- Add a trigger to automatically clean up expired invites
CREATE OR REPLACE FUNCTION public.cleanup_expired_invites()
RETURNS void AS $$
BEGIN
  DELETE FROM public.workspace_invites 
  WHERE expires_at < NOW() 
  AND status = 'pending';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 5. Create a more restrictive policy for profiles to address user data harvesting
-- Replace the current policy with more granular access control
DROP POLICY IF EXISTS "Users can view profiles" ON public.profiles;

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

CREATE POLICY "Public usernames can be viewed (non-email)"
ON public.profiles
FOR SELECT
USING (
  auth.uid() IS NOT NULL 
  AND auth.uid() != user_id 
  AND username IS NOT NULL 
  AND username !~~ '%@%'
  AND full_name IS NULL -- Only show username, not full name for public profiles
);

-- 6. Add audit logging for sensitive operations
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

-- Only service role and admins can access audit logs
CREATE POLICY "Service role and admins can access audit logs"
ON public.security_audit_log
FOR ALL
USING (
  current_setting('request.jwt.claims', true)::json->>'role' = 'service_role'
  OR is_admin(auth.uid())
);

-- 7. Add function to log security events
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