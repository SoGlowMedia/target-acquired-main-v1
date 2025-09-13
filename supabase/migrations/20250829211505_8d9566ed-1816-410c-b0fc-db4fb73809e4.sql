-- Security fix for subscribers table: Strengthen RLS policies and data integrity

-- 1. First, ensure all existing records have proper user_id values
-- Update any NULL user_id values (this should not happen in normal operation)
UPDATE public.subscribers 
SET user_id = (
  SELECT id FROM auth.users WHERE email = subscribers.email LIMIT 1
)
WHERE user_id IS NULL 
AND email IN (SELECT email FROM auth.users);

-- Delete any records that cannot be linked to a user (orphaned records)
DELETE FROM public.subscribers 
WHERE user_id IS NULL;

-- 2. Make user_id NOT NULL and add proper constraints
ALTER TABLE public.subscribers 
ALTER COLUMN user_id SET NOT NULL;

-- 3. Drop existing potentially vulnerable RLS policies
DROP POLICY IF EXISTS "users_can_select_own_subscription" ON public.subscribers;
DROP POLICY IF EXISTS "users_can_delete_own_subscription" ON public.subscribers;
DROP POLICY IF EXISTS "service_role_can_insert_subscriptions" ON public.subscribers;
DROP POLICY IF EXISTS "service_role_can_update_subscriptions" ON public.subscribers;

-- 4. Create more restrictive and explicit RLS policies

-- Users can only view their own subscription data
CREATE POLICY "users_view_own_subscription_only" ON public.subscribers
  FOR SELECT 
  TO authenticated
  USING (
    user_id = auth.uid() 
    AND user_id IS NOT NULL 
    AND auth.uid() IS NOT NULL
  );

-- Only service role can insert subscription data
CREATE POLICY "service_role_insert_subscriptions" ON public.subscribers
  FOR INSERT 
  TO service_role
  WITH CHECK (true);

-- Only service role can update subscription data
CREATE POLICY "service_role_update_subscriptions" ON public.subscribers
  FOR UPDATE 
  TO service_role
  USING (true)
  WITH CHECK (true);

-- Users can only delete their own subscription (for account deletion)
CREATE POLICY "users_delete_own_subscription_only" ON public.subscribers
  FOR DELETE 
  TO authenticated
  USING (
    user_id = auth.uid() 
    AND user_id IS NOT NULL 
    AND auth.uid() IS NOT NULL
  );

-- 5. Add a function to safely check subscription status with proper access control
CREATE OR REPLACE FUNCTION public.get_own_subscription_status()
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
  -- Get current authenticated user
  current_user_id := auth.uid();
  
  -- Security check: ensure user is authenticated
  IF current_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  
  -- Return subscription status for current user only
  RETURN QUERY
  SELECT 
    COALESCE(s.subscribed, false) OR COALESCE(s.admin_granted_access, false) OR (s.is_trial = true AND s.trial_end_date > NOW()),
    CASE 
      WHEN s.admin_granted_access = true THEN 'admin_grant'
      WHEN s.subscribed = true THEN 'subscription'
      WHEN s.is_trial = true AND s.trial_end_date > NOW() THEN 'trial'
      ELSE 'none'
    END,
    COALESCE(s.subscription_end, s.trial_end_date),
    s.subscription_tier,
    COALESCE(s.is_trial, false)
  FROM public.subscribers s
  WHERE s.user_id = current_user_id;
  
  -- If no record found, return default values
  IF NOT FOUND THEN
    RETURN QUERY SELECT false, 'none'::text, NULL::timestamp with time zone, NULL::text, false;
  END IF;
END;
$$;

-- 6. Create audit trigger for subscription changes
CREATE OR REPLACE FUNCTION public.audit_subscription_access()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
DECLARE
  caller_role text;
  caller_id uuid;
BEGIN
  caller_role := coalesce(
    current_setting('request.jwt.claims', true)::json->>'role',
    'authenticated'
  );
  caller_id := auth.uid();
  
  -- Log sensitive operations
  IF TG_OP IN ('INSERT', 'UPDATE', 'DELETE') THEN
    INSERT INTO public.subscription_audit_log (
      user_id,
      action,
      record_id,
      old_values,
      new_values,
      performed_by,
      performed_at
    ) VALUES (
      COALESCE(NEW.user_id, OLD.user_id),
      TG_OP || '_SUBSCRIPTION',
      COALESCE(NEW.id, OLD.id),
      CASE WHEN TG_OP IN ('UPDATE', 'DELETE') THEN row_to_json(OLD) ELSE NULL END,
      CASE WHEN TG_OP IN ('INSERT', 'UPDATE') THEN row_to_json(NEW) ELSE NULL END,
      caller_id,
      NOW()
    );
  END IF;
  
  RETURN COALESCE(NEW, OLD);
END;
$$;

-- Create the audit trigger
DROP TRIGGER IF EXISTS audit_subscription_changes ON public.subscribers;
CREATE TRIGGER audit_subscription_changes
  AFTER INSERT OR UPDATE OR DELETE ON public.subscribers
  FOR EACH ROW EXECUTE FUNCTION public.audit_subscription_access();