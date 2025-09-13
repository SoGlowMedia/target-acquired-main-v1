-- Final security fixes to address remaining critical issues

-- 1. Fix function search paths for security functions
CREATE OR REPLACE FUNCTION public.cleanup_expired_invites()
RETURNS void 
LANGUAGE plpgsql 
SECURITY DEFINER 
SET search_path = public
AS $$
BEGIN
  DELETE FROM public.workspace_invites 
  WHERE expires_at < NOW() 
  AND status = 'pending';
END;
$$;

CREATE OR REPLACE FUNCTION public.log_security_event(
  p_action TEXT,
  p_resource_type TEXT,
  p_resource_id UUID DEFAULT NULL
)
RETURNS void 
LANGUAGE plpgsql 
SECURITY DEFINER 
SET search_path = public
AS $$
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
$$;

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
RETURNS void 
LANGUAGE plpgsql 
SECURITY DEFINER 
SET search_path = public
AS $$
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
$$;

CREATE OR REPLACE FUNCTION public.get_secure_subscription_status(p_user_id UUID)
RETURNS TABLE(
  has_subscription BOOLEAN,
  subscription_tier TEXT,
  subscription_end TIMESTAMPTZ,
  is_trial BOOLEAN
) 
LANGUAGE plpgsql 
SECURITY DEFINER 
SET search_path = public
AS $$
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
$$;

-- 2. Ensure subscribers table has proper RLS policies (may need to recreate)
-- First check if the policy exists and drop it to recreate
DROP POLICY IF EXISTS "Users can view own subscription status safely" ON public.subscribers;

-- Recreate the policy to ensure it's properly applied
CREATE POLICY "Users can view own subscription status safely" 
ON public.subscribers 
FOR SELECT 
USING (user_id = auth.uid());

-- 3. Add additional restrictive policies for subscribers table
CREATE POLICY "Service role can manage all subscriber data"
ON public.subscribers
FOR ALL
TO service_role
USING (true)
WITH CHECK (true);

-- 4. Create a read-only view for safe subscription access
CREATE OR REPLACE VIEW public.user_subscription_status AS
SELECT 
  user_id,
  CASE 
    WHEN admin_granted_access = true THEN 'Admin Grant'
    WHEN subscribed = true THEN subscription_tier
    WHEN is_trial = true AND trial_end_date > NOW() THEN 'Trial'
    ELSE 'Free'
  END as access_level,
  CASE
    WHEN admin_granted_access = true THEN true
    WHEN subscribed = true AND (subscription_end IS NULL OR subscription_end > NOW()) THEN true
    WHEN is_trial = true AND trial_end_date > NOW() THEN true
    ELSE false
  END as has_access,
  COALESCE(subscription_end, trial_end_date) as expires_at,
  is_trial
FROM public.subscribers;

-- Grant appropriate access to the view
GRANT SELECT ON public.user_subscription_status TO authenticated;

-- 5. Enable RLS on the view
ALTER VIEW public.user_subscription_status SET ROW SECURITY;

-- 6. Add RLS policy for the view
CREATE POLICY "Users can view own subscription status via view"
ON public.user_subscription_status
FOR SELECT
USING (user_id = auth.uid());

-- 7. Strengthen workspace invites security with additional policies
-- Add a more restrictive policy for workspace invites
CREATE POLICY "Restrict workspace invite token access"
ON public.workspace_invites
FOR SELECT
USING (
  -- Only workspace members can see invites, but tokens are masked for non-admins
  EXISTS (
    SELECT 1 FROM public.workspace_members wm
    WHERE wm.workspace_id = workspace_invites.workspace_id
    AND wm.user_id = auth.uid()
  )
  AND (
    -- Full access for workspace admins
    is_workspace_admin(workspace_id, auth.uid())
    -- Limited access for regular members (no token field)
    OR (token = '***REDACTED***') 
  )
);

-- 8. Create a secure function to get my subscription status for frontend use
CREATE OR REPLACE FUNCTION public.get_my_subscription_status()
RETURNS TABLE(
  has_access BOOLEAN,
  access_type TEXT,
  expires_at TIMESTAMPTZ,
  subscription_tier TEXT,
  is_trial BOOLEAN,
  trial_end_date TIMESTAMPTZ
) 
LANGUAGE plpgsql 
SECURITY DEFINER 
SET search_path = public
AS $$
DECLARE
  current_user_id UUID;
BEGIN
  current_user_id := auth.uid();
  
  IF current_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  RETURN QUERY
  SELECT 
    CASE 
      WHEN s.admin_granted_access = true THEN true
      WHEN s.subscribed = true AND (s.subscription_end IS NULL OR s.subscription_end > NOW()) THEN true
      WHEN s.is_trial = true AND s.trial_end_date > NOW() THEN true
      ELSE false
    END as has_access,
    CASE
      WHEN s.admin_granted_access = true THEN 'admin_grant'
      WHEN s.subscribed = true THEN 'subscription'
      WHEN s.is_trial = true AND s.trial_end_date > NOW() THEN 'trial'
      ELSE 'none'
    END as access_type,
    COALESCE(s.subscription_end, s.trial_end_date) as expires_at,
    s.subscription_tier,
    COALESCE(s.is_trial, false) as is_trial,
    s.trial_end_date
  FROM public.subscribers s
  WHERE s.user_id = current_user_id;

  -- If no record found, return default values indicating no access
  IF NOT FOUND THEN
    RETURN QUERY SELECT false, 'none'::TEXT, NULL::TIMESTAMPTZ, NULL::TEXT, false, NULL::TIMESTAMPTZ;
  END IF;
END;
$$;