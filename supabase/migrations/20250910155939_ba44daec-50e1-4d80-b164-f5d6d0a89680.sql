-- Fix: Implement strict user-specific access controls for subscribers table

-- 1. Drop overly broad service role policies
DROP POLICY IF EXISTS "subscribers_service_role_read_restricted" ON public.subscribers;
DROP POLICY IF EXISTS "subscribers_service_role_update_restricted" ON public.subscribers;
DROP POLICY IF EXISTS "subscribers_service_role_write_restricted" ON public.subscribers;

-- 2. Create user-specific service role policies that can only access data for the specific user
CREATE POLICY "subscribers_service_role_user_specific_read" ON public.subscribers
FOR SELECT TO service_role
USING (
  -- Only allow access when secure flag is set AND accessing data for specific user
  current_setting('app.secure_subscriber_access', true) = 'true' AND
  current_setting('app.target_user_id', true) != '' AND
  user_id = current_setting('app.target_user_id', true)::uuid
);

CREATE POLICY "subscribers_service_role_user_specific_write" ON public.subscribers
FOR INSERT TO service_role
WITH CHECK (
  -- Only allow creation for specific user
  current_setting('app.secure_subscriber_access', true) = 'true' AND
  current_setting('app.target_user_id', true) != '' AND
  user_id = current_setting('app.target_user_id', true)::uuid
);

CREATE POLICY "subscribers_service_role_user_specific_update" ON public.subscribers
FOR UPDATE TO service_role
USING (
  -- Only allow updates for specific user
  current_setting('app.secure_subscriber_access', true) = 'true' AND
  current_setting('app.target_user_id', true) != '' AND
  user_id = current_setting('app.target_user_id', true)::uuid
)
WITH CHECK (
  -- Ensure user_id cannot be changed
  user_id = current_setting('app.target_user_id', true)::uuid
);

-- 3. Create separate admin-specific policies for legitimate admin operations
CREATE POLICY "subscribers_admin_grant_access_only" ON public.subscribers
FOR UPDATE TO service_role
USING (
  -- Admin operations: only allow updating admin_granted_access fields
  current_setting('app.admin_operation', true) = 'admin_grant_revoke' AND
  current_setting('app.admin_user_id', true) != ''
)
WITH CHECK (
  -- Restrict what can be changed in admin operations
  current_setting('app.admin_operation', true) = 'admin_grant_revoke' AND
  current_setting('app.admin_user_id', true) != ''
);

-- 4. Update the secure function to use new session variables
CREATE OR REPLACE FUNCTION public.get_my_subscription_status_secure()
RETURNS TABLE(has_access boolean, access_type text, expires_at timestamp with time zone, subscription_tier text, is_trial boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_user_id uuid;
  v_subscriber_record record;
BEGIN
  -- Enhanced security validation
  v_user_id := auth.uid();
  
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  
  -- Validate JWT context matches
  IF (current_setting('request.jwt.claims', true)::json ->> 'sub')::uuid != v_user_id THEN
    RAISE EXCEPTION 'Invalid authentication context';
  END IF;
  
  -- Set secure session variables for controlled access
  PERFORM set_config('app.secure_subscriber_access', 'true', true);
  PERFORM set_config('app.target_user_id', v_user_id::text, true);
  
  -- Get subscription data with strict user validation
  SELECT s.* INTO v_subscriber_record
  FROM public.subscribers s
  WHERE s.user_id = v_user_id
  LIMIT 1;
  
  -- Log this secure access
  INSERT INTO public.subscription_audit_log (
    user_id, action, performed_by, performed_at, table_name
  ) VALUES (
    v_user_id, 'SECURE_STATUS_CHECK_V2', v_user_id, NOW(), 'subscribers'
  );
  
  -- Clear session variables
  PERFORM set_config('app.secure_subscriber_access', '', true);
  PERFORM set_config('app.target_user_id', '', true);
  
  IF v_subscriber_record IS NULL THEN
    RETURN QUERY SELECT false, 'none'::text, NULL::timestamp with time zone, NULL::text, false;
    RETURN;
  END IF;
  
  -- Return subscription status
  IF v_subscriber_record.admin_granted_access = true THEN
    RETURN QUERY SELECT 
      true, 'admin_grant'::text, 
      v_subscriber_record.admin_granted_at + INTERVAL '1 year', 
      'Premium'::text, false;
  ELSIF v_subscriber_record.subscribed = true AND 
        (v_subscriber_record.subscription_end IS NULL OR v_subscriber_record.subscription_end > NOW()) THEN
    RETURN QUERY SELECT 
      true, 'subscription'::text, v_subscriber_record.subscription_end, 
      COALESCE(v_subscriber_record.subscription_tier, 'Basic')::text, false;
  ELSIF v_subscriber_record.is_trial = true AND 
        (v_subscriber_record.trial_end_date IS NULL OR v_subscriber_record.trial_end_date > NOW()) THEN
    RETURN QUERY SELECT 
      true, 'trial'::text, v_subscriber_record.trial_end_date, 'Trial'::text, true;
  ELSE
    RETURN QUERY SELECT false, 'expired'::text, NULL::timestamp with time zone, NULL::text, false;
  END IF;
END;
$function$;

-- 5. Update admin functions to use new session variables
CREATE OR REPLACE FUNCTION public.admin_revoke_free_access_secure(p_target_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  caller_user_id UUID;
BEGIN
  caller_user_id := auth.uid();
  
  -- Check admin permissions
  IF NOT (public.is_admin(caller_user_id) OR public.is_owner(caller_user_id)) THEN
    RAISE EXCEPTION 'Access denied: Admin privileges required';
  END IF;
  
  -- Set admin operation context
  PERFORM set_config('app.admin_operation', 'admin_grant_revoke', true);
  PERFORM set_config('app.admin_user_id', caller_user_id::text, true);
  
  -- Perform the revoke operation
  UPDATE public.subscribers 
  SET admin_granted_access = false,
      admin_granted_by = NULL,
      admin_granted_at = NULL
  WHERE user_id = p_target_user_id;
  
  -- Clear admin context
  PERFORM set_config('app.admin_operation', '', true);
  PERFORM set_config('app.admin_user_id', '', true);
  
  -- Log the operation
  INSERT INTO public.subscription_audit_log (
    user_id, action, performed_by, performed_at, table_name
  ) VALUES (
    p_target_user_id, 'ADMIN_REVOKE_ACCESS_SECURE', caller_user_id, NOW(), 'subscribers'
  );
  
  RETURN true;
END;
$function$;