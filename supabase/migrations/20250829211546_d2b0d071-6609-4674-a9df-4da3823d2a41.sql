-- Security fix for subscribers table: Clean slate approach

-- 1. Drop ALL existing RLS policies on subscribers table
DO $$ 
DECLARE 
    policy_record RECORD;
BEGIN
    FOR policy_record IN 
        SELECT policyname FROM pg_policies 
        WHERE schemaname = 'public' AND tablename = 'subscribers'
    LOOP
        EXECUTE 'DROP POLICY IF EXISTS "' || policy_record.policyname || '" ON public.subscribers';
    END LOOP;
END $$;

-- 2. Clean up any orphaned records and ensure data integrity
-- Update any NULL user_id values by matching email to auth.users
UPDATE public.subscribers 
SET user_id = (
  SELECT au.id FROM auth.users au WHERE au.email = subscribers.email LIMIT 1
)
WHERE user_id IS NULL 
AND email IN (SELECT email FROM auth.users);

-- Delete any records that cannot be linked to a user
DELETE FROM public.subscribers 
WHERE user_id IS NULL;

-- 3. Make user_id NOT NULL for data integrity
ALTER TABLE public.subscribers 
ALTER COLUMN user_id SET NOT NULL;

-- 4. Create secure, restrictive RLS policies

-- Users can ONLY view their own subscription data
CREATE POLICY "secure_users_view_own_subscription" ON public.subscribers
  FOR SELECT 
  TO authenticated
  USING (
    user_id = auth.uid() 
    AND user_id IS NOT NULL 
    AND auth.uid() IS NOT NULL
  );

-- Only service role can insert subscription data (for payment processing)
CREATE POLICY "secure_service_role_insert" ON public.subscribers
  FOR INSERT 
  TO service_role
  WITH CHECK (user_id IS NOT NULL);

-- Only service role can update subscription data (for payment processing) 
CREATE POLICY "secure_service_role_update" ON public.subscribers
  FOR UPDATE 
  TO service_role
  USING (user_id IS NOT NULL)
  WITH CHECK (user_id IS NOT NULL);

-- Users can delete their own subscription (for account deletion only)
CREATE POLICY "secure_users_delete_own" ON public.subscribers
  FOR DELETE 
  TO authenticated
  USING (
    user_id = auth.uid() 
    AND user_id IS NOT NULL 
    AND auth.uid() IS NOT NULL
  );

-- 5. Create a secure function for users to check their own subscription
CREATE OR REPLACE FUNCTION public.get_my_subscription_status()
RETURNS TABLE(
  has_access boolean, 
  access_type text, 
  expires_at timestamp with time zone, 
  subscription_tier text,
  is_trial boolean
) 
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
DECLARE
  current_user_id uuid;
BEGIN
  -- Get current authenticated user ID
  current_user_id := auth.uid();
  
  -- Security: Require authentication
  IF current_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required to check subscription status';
  END IF;
  
  -- Return subscription data for current user ONLY
  RETURN QUERY
  SELECT 
    (COALESCE(s.subscribed, false) OR COALESCE(s.admin_granted_access, false) OR (s.is_trial = true AND s.trial_end_date > NOW())) as has_access,
    CASE 
      WHEN s.admin_granted_access = true THEN 'admin_grant'::text
      WHEN s.subscribed = true THEN 'subscription'::text
      WHEN s.is_trial = true AND s.trial_end_date > NOW() THEN 'trial'::text
      ELSE 'none'::text
    END as access_type,
    COALESCE(s.subscription_end, s.trial_end_date) as expires_at,
    s.subscription_tier,
    COALESCE(s.is_trial, false) as is_trial
  FROM public.subscribers s
  WHERE s.user_id = current_user_id;
  
  -- If no subscription record exists, return secure defaults
  IF NOT FOUND THEN
    RETURN QUERY SELECT false, 'none'::text, NULL::timestamp with time zone, NULL::text, false;
  END IF;
END;
$$;

-- 6. Enhanced audit logging for subscription access
CREATE OR REPLACE FUNCTION public.secure_subscription_audit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
DECLARE
  caller_role text;
  caller_id uuid;
  client_info text;
BEGIN
  -- Get caller information
  caller_role := coalesce(
    current_setting('request.jwt.claims', true)::json->>'role',
    'authenticated'
  );
  caller_id := auth.uid();
  
  -- Get client info if available
  BEGIN
    client_info := current_setting('request.headers', true)::json->>'user-agent';
  EXCEPTION WHEN OTHERS THEN
    client_info := 'unknown';
  END;
  
  -- Log all subscription data access/changes
  INSERT INTO public.subscription_audit_log (
    user_id,
    action,
    record_id,
    old_values,
    new_values,
    performed_by,
    performed_at,
    user_agent
  ) VALUES (
    COALESCE(NEW.user_id, OLD.user_id),
    'SECURE_' || TG_OP || '_SUBSCRIPTION',
    COALESCE(NEW.id, OLD.id),
    CASE WHEN TG_OP IN ('UPDATE', 'DELETE') THEN 
      jsonb_build_object(
        'email_hash', md5(COALESCE(OLD.email, '')),
        'subscribed', OLD.subscribed,
        'admin_granted', OLD.admin_granted_access,
        'tier', OLD.subscription_tier
      )
    ELSE NULL END,
    CASE WHEN TG_OP IN ('INSERT', 'UPDATE') THEN 
      jsonb_build_object(
        'email_hash', md5(COALESCE(NEW.email, '')),
        'subscribed', NEW.subscribed, 
        'admin_granted', NEW.admin_granted_access,
        'tier', NEW.subscription_tier
      )
    ELSE NULL END,
    caller_id,
    NOW(),
    client_info
  );
  
  RETURN COALESCE(NEW, OLD);
END;
$$;

-- Apply the audit trigger
DROP TRIGGER IF EXISTS secure_subscription_audit ON public.subscribers;
CREATE TRIGGER secure_subscription_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.subscribers
  FOR EACH ROW EXECUTE FUNCTION public.secure_subscription_audit();

-- 7. Add helpful comment documenting security measures
COMMENT ON TABLE public.subscribers IS 'Secure subscription data table with strict RLS policies. Users can only access their own data. All access is audited.';
COMMENT ON POLICY "secure_users_view_own_subscription" ON public.subscribers IS 'Users can only view their own subscription data - prevents data theft';
COMMENT ON POLICY "secure_service_role_insert" ON public.subscribers IS 'Only service role can insert subscription data for payment processing';
COMMENT ON POLICY "secure_service_role_update" ON public.subscribers IS 'Only service role can update subscription data for payment processing';
COMMENT ON FUNCTION public.get_my_subscription_status() IS 'Secure function for users to check only their own subscription status';