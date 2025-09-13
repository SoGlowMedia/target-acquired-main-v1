-- Create admin role system and fix security issues

-- 1. Create admin_users table for proper admin management
CREATE TABLE public.admin_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  granted_by UUID REFERENCES auth.users(id),
  granted_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  UNIQUE(user_id)
);

-- Enable RLS on admin_users
ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;

-- Create policies for admin_users table
CREATE POLICY "Admins can view admin users"
ON public.admin_users FOR SELECT
USING (EXISTS (
  SELECT 1 FROM public.admin_users au 
  WHERE au.user_id = auth.uid()
));

CREATE POLICY "Service role can manage admin users"
ON public.admin_users FOR ALL
USING (((current_setting('request.jwt.claims', true))::json ->> 'role') = 'service_role')
WITH CHECK (((current_setting('request.jwt.claims', true))::json ->> 'role') = 'service_role');

-- 2. Create function to check if user is admin
CREATE OR REPLACE FUNCTION public.is_admin(user_id_param UUID DEFAULT auth.uid())
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.admin_users 
    WHERE user_id = COALESCE(user_id_param, auth.uid())
  );
END;
$$;

-- 3. Fix subscribers table RLS policies - remove the overly permissive update policy
DROP POLICY IF EXISTS "update_own_subscription" ON public.subscribers;

-- Create more restrictive RLS policies for subscribers
CREATE POLICY "Service role can update subscriptions"
ON public.subscribers FOR UPDATE
USING (((current_setting('request.jwt.claims', true))::json ->> 'role') = 'service_role');

-- 4. Update admin_grant_free_access function to use proper admin checking
CREATE OR REPLACE FUNCTION public.admin_grant_free_access(p_target_user_id uuid, p_target_email text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
DECLARE
  admin_user_id UUID;
BEGIN
  admin_user_id := auth.uid();
  
  -- Check if caller is admin using the new admin system
  IF NOT public.is_admin(admin_user_id) THEN
    RAISE EXCEPTION 'Only administrators can grant free access';
  END IF;
  
  -- Grant free access
  INSERT INTO public.subscribers (
    user_id,
    email,
    subscribed,
    is_trial,
    admin_granted_access,
    admin_granted_by,
    admin_granted_at,
    subscription_tier,
    updated_at
  ) VALUES (
    p_target_user_id,
    p_target_email,
    false,
    false,
    true,
    admin_user_id,
    NOW(),
    'Admin Grant',
    NOW()
  )
  ON CONFLICT (email) DO UPDATE SET
    admin_granted_access = true,
    admin_granted_by = admin_user_id,
    admin_granted_at = NOW(),
    subscription_tier = 'Admin Grant',
    updated_at = NOW();
  
  RETURN true;
END;
$$;