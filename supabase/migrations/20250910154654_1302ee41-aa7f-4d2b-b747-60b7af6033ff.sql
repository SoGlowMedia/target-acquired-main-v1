-- Fix security vulnerability in subscribers table RLS policies
-- First drop existing function to avoid conflicts
DROP FUNCTION IF EXISTS public.get_my_subscription_status();

-- Remove the overly broad service role policy
DROP POLICY IF EXISTS "subscribers_service_role_controlled_access" ON public.subscribers;

-- Create more restrictive, operation-specific service role policies
CREATE POLICY "subscribers_service_role_read_restricted" 
ON public.subscribers 
FOR SELECT 
TO service_role
USING (
  -- Only allow service role reads when:
  -- 1. Secure access flag is explicitly set by trusted functions, AND
  -- 2. There's a valid user context in the JWT claims
  current_setting('app.secure_subscriber_access', true) = 'true'
  AND (current_setting('request.jwt.claims', true)::json ->> 'sub') IS NOT NULL
);

CREATE POLICY "subscribers_service_role_write_restricted" 
ON public.subscribers 
FOR INSERT 
TO service_role
WITH CHECK (
  -- Only allow service role writes when:
  -- 1. Secure access flag is set, AND  
  -- 2. Valid user context exists
  current_setting('app.secure_subscriber_access', true) = 'true'
  AND (current_setting('request.jwt.claims', true)::json ->> 'sub') IS NOT NULL
);

CREATE POLICY "subscribers_service_role_update_restricted" 
ON public.subscribers 
FOR UPDATE 
TO service_role
USING (
  current_setting('app.secure_subscriber_access', true) = 'true'
  AND (current_setting('request.jwt.claims', true)::json ->> 'sub') IS NOT NULL
)
WITH CHECK (
  current_setting('app.secure_subscriber_access', true) = 'true'
  AND (current_setting('request.jwt.claims', true)::json ->> 'sub') IS NOT NULL
);

-- Strengthen the user read policy with additional validation
DROP POLICY IF EXISTS "subscribers_user_read_own_status" ON public.subscribers;
CREATE POLICY "subscribers_user_read_own_secure" 
ON public.subscribers 
FOR SELECT 
USING (
  -- Enhanced security: Multiple validation layers
  auth.uid() IS NOT NULL 
  AND user_id = auth.uid()
  AND user_id IS NOT NULL
  -- Ensure the authenticated user context matches
  AND (current_setting('request.jwt.claims', true)::json ->> 'sub')::uuid = auth.uid()
);

-- Add a new function to securely get subscription status with enhanced validation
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
SET search_path TO 'public'
AS $function$
DECLARE
  v_user_id uuid;
  v_subscriber_record record;
BEGIN
  -- Get authenticated user with enhanced validation
  v_user_id := auth.uid();
  
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  
  -- Validate JWT context matches
  IF (current_setting('request.jwt.claims', true)::json ->> 'sub')::uuid != v_user_id THEN
    RAISE EXCEPTION 'Invalid authentication context';
  END IF;
  
  -- Set secure access flag for controlled data access
  PERFORM set_config('app.secure_subscriber_access', 'true', true);
  
  -- Get subscription data with strict user validation
  SELECT s.* INTO v_subscriber_record
  FROM public.subscribers s
  WHERE s.user_id = v_user_id
  LIMIT 1;
  
  -- Log this secure access
  INSERT INTO public.subscription_audit_log (
    user_id,
    action,
    performed_by,
    performed_at,
    table_name
  ) VALUES (
    v_user_id,
    'SECURE_STATUS_CHECK',
    v_user_id,
    NOW(),
    'subscribers'
  );
  
  IF v_subscriber_record IS NULL THEN
    -- No subscription record exists
    RETURN QUERY SELECT false, 'none'::text, NULL::timestamp with time zone, NULL::text, false;
    RETURN;
  END IF;
  
  -- Determine access type and status
  IF v_subscriber_record.admin_granted_access = true THEN
    RETURN QUERY SELECT 
      true, 
      'admin_granted'::text, 
      v_subscriber_record.admin_granted_at + INTERVAL '1 year', 
      'Premium'::text, 
      false;
  ELSIF v_subscriber_record.subscribed = true AND 
        (v_subscriber_record.subscription_end IS NULL OR v_subscriber_record.subscription_end > NOW()) THEN
    RETURN QUERY SELECT 
      true, 
      'subscription'::text, 
      v_subscriber_record.subscription_end, 
      COALESCE(v_subscriber_record.subscription_tier, 'Basic')::text, 
      false;
  ELSIF v_subscriber_record.is_trial = true AND 
        (v_subscriber_record.trial_end_date IS NULL OR v_subscriber_record.trial_end_date > NOW()) THEN
    RETURN QUERY SELECT 
      true, 
      'trial'::text, 
      v_subscriber_record.trial_end_date, 
      'Trial'::text, 
      true;
  ELSE
    RETURN QUERY SELECT false, 'expired'::text, NULL::timestamp with time zone, NULL::text, false;
  END IF;
END;
$function$;

-- Add a security trigger to monitor suspicious access patterns
CREATE OR REPLACE FUNCTION public.audit_subscribers_access()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  caller_role text;
  caller_id uuid;
  access_method text;
BEGIN
  caller_role := coalesce(
    current_setting('request.jwt.claims', true)::json ->> 'role',
    'anonymous'
  );
  
  caller_id := CASE 
    WHEN caller_role != 'anonymous' THEN 
      (current_setting('request.jwt.claims', true)::json ->> 'sub')::uuid
    ELSE NULL 
  END;
  
  -- Determine access method
  access_method := CASE
    WHEN caller_role = 'service_role' THEN 'service_role'
    WHEN caller_role = 'authenticated' THEN 'authenticated_user'
    ELSE 'anonymous'
  END;
  
  -- Log all access attempts for security monitoring
  INSERT INTO public.subscription_audit_log (
    user_id,
    action,
    record_id,
    performed_by,
    performed_at,
    table_name,
    old_values,
    new_values
  ) VALUES (
    COALESCE(NEW.user_id, OLD.user_id),
    TG_OP || '_SUBSCRIBERS_' || access_method,
    COALESCE(NEW.id, OLD.id),
    caller_id,
    NOW(),
    'subscribers',
    CASE WHEN TG_OP IN ('UPDATE', 'DELETE') THEN to_jsonb(OLD) ELSE NULL END,
    CASE WHEN TG_OP IN ('INSERT', 'UPDATE') THEN to_jsonb(NEW) ELSE NULL END
  );
  
  -- Alert on suspicious patterns (anonymous access attempts)
  IF caller_role = 'anonymous' THEN
    RAISE WARNING 'Suspicious access attempt to subscribers table by anonymous user';
  END IF;
  
  RETURN COALESCE(NEW, OLD);
END;
$function$;

-- Create the audit trigger
DROP TRIGGER IF EXISTS audit_subscribers_access ON public.subscribers;
CREATE TRIGGER audit_subscribers_access
  AFTER INSERT OR UPDATE OR DELETE ON public.subscribers
  FOR EACH ROW
  EXECUTE FUNCTION public.audit_subscribers_access();