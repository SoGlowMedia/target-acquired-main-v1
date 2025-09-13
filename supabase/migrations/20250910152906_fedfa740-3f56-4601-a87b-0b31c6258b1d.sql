-- Critical Security Fix: Restrict service role access to subscribers table
-- This addresses the security vulnerability where service role had unrestricted access
-- to all customer payment and subscription data

-- Drop the overly permissive service role policy
DROP POLICY IF EXISTS "subscribers_service_role_access" ON public.subscribers;

-- Create a more restrictive service role policy that validates the operation context
-- Service role can only access data when there's a valid user context or through secure functions
CREATE POLICY "subscribers_service_role_restricted_access"
ON public.subscribers
FOR ALL
TO service_role
USING (
  -- Only allow service role access when:
  -- 1. There's a valid user ID in the JWT claims (edge function acting on behalf of user)
  -- 2. Or the access is through a secure RPC function (admin operations)
  (current_setting('request.jwt.claims', true)::json->>'sub') IS NOT NULL
  OR current_setting('app.secure_subscriber_access', true) = 'true'
)
WITH CHECK (
  (current_setting('request.jwt.claims', true)::json->>'sub') IS NOT NULL
  OR current_setting('app.secure_subscriber_access', true) = 'true'
);

-- Update existing secure functions to use the bypass flag
CREATE OR REPLACE FUNCTION public.get_subscriber_secure(p_user_id uuid)
RETURNS TABLE(user_id uuid, email_address text, stripe_customer_id text, subscribed boolean, subscription_tier text, subscription_end timestamp with time zone, is_trial boolean, trial_start_date timestamp with time zone, trial_end_date timestamp with time zone)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  caller_role text;
BEGIN
  -- Only service role can decrypt sensitive data
  caller_role := coalesce(
    current_setting('request.jwt.claims', true)::json->>'role',
    'authenticated'
  );
  
  IF caller_role != 'service_role' THEN
    RAISE EXCEPTION 'Access denied: Service role required for sensitive data access';
  END IF;
  
  -- Set secure access flag to bypass RLS
  PERFORM set_config('app.secure_subscriber_access', 'true', true);
  
  -- Log this access
  INSERT INTO public.subscription_audit_log (
    user_id,
    action,
    performed_by,
    performed_at,
    table_name
  ) VALUES (
    p_user_id,
    'SECURE_READ',
    auth.uid(),
    NOW(),
    'subscribers'
  );
  
  RETURN QUERY
  SELECT 
    s.user_id,
    s.email::text, -- Return plaintext email only to service role
    public.decrypt_stripe_data(s.stripe_customer_id_encrypted, s.user_id)::text,
    s.subscribed,
    s.subscription_tier,
    s.subscription_end,
    s.is_trial,
    s.trial_start_date,
    s.trial_end_date
  FROM public.subscribers s
  WHERE s.user_id = p_user_id;
END;
$function$;

-- Update upsert function to use bypass flag
CREATE OR REPLACE FUNCTION public.upsert_secure_subscriber(p_user_id uuid, p_email text, p_stripe_customer_id text DEFAULT NULL::text, p_subscribed boolean DEFAULT false, p_subscription_tier text DEFAULT NULL::text, p_subscription_end timestamp with time zone DEFAULT NULL::timestamp with time zone, p_is_trial boolean DEFAULT false, p_trial_start_date timestamp with time zone DEFAULT NULL::timestamp with time zone, p_trial_end_date timestamp with time zone DEFAULT NULL::timestamp with time zone)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_subscriber_id uuid;
  v_encrypted_customer_id text;
  v_email_hash text;
  caller_role text;
BEGIN
  -- Security check: Only service role or the user themselves can update
  caller_role := coalesce(
    current_setting('request.jwt.claims', true)::json->>'role',
    'authenticated'
  );
  
  IF caller_role != 'service_role' AND auth.uid() != p_user_id THEN
    RAISE EXCEPTION 'Access denied: Cannot modify subscription for other users';
  END IF;
  
  -- Set secure access flag to bypass RLS
  PERFORM set_config('app.secure_subscriber_access', 'true', true);
  
  -- Encrypt sensitive data
  v_encrypted_customer_id := CASE 
    WHEN p_stripe_customer_id IS NOT NULL THEN 
      public.encrypt_stripe_data(p_stripe_customer_id, p_user_id)
    ELSE NULL 
  END;
  
  v_email_hash := public.hash_email(p_email);
  
  -- Insert or update with only encrypted/hashed sensitive data
  INSERT INTO public.subscribers (
    user_id,
    email_hash,
    email_encrypted,
    stripe_customer_id_encrypted,
    subscribed,
    subscription_tier,
    subscription_end,
    is_trial,
    trial_start_date,
    trial_end_date,
    updated_at,
    created_at
  ) VALUES (
    p_user_id,
    v_email_hash,
    public.encrypt_sensitive_data(p_email, p_user_id),
    v_encrypted_customer_id,
    p_subscribed,
    p_subscription_tier,
    p_subscription_end,
    p_is_trial,
    p_trial_start_date,
    p_trial_end_date,
    NOW(),
    NOW()
  )
  ON CONFLICT (user_id) DO UPDATE SET
    email_hash = v_email_hash,
    email_encrypted = public.encrypt_sensitive_data(p_email, p_user_id),
    stripe_customer_id_encrypted = v_encrypted_customer_id,
    subscribed = p_subscribed,
    subscription_tier = p_subscription_tier,
    subscription_end = p_subscription_end,
    is_trial = p_is_trial,
    trial_start_date = p_trial_start_date,
    trial_end_date = p_trial_end_date,
    updated_at = NOW()
  RETURNING id INTO v_subscriber_id;
  
  -- Log this operation
  INSERT INTO public.subscription_audit_log (
    user_id,
    action,
    record_id,
    performed_by,
    performed_at,
    table_name
  ) VALUES (
    p_user_id,
    'SECURE_UPSERT',
    v_subscriber_id,
    auth.uid(),
    NOW(),
    'subscribers'
  );
  
  RETURN v_subscriber_id;
END;
$function$;

-- Create secure function for getting user's own subscription status (used by edge functions)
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
  caller_role text;
BEGIN
  v_user_id := auth.uid();
  caller_role := coalesce(
    current_setting('request.jwt.claims', true)::json->>'role',
    'authenticated'
  );
  
  IF v_user_id IS NULL THEN
    -- Return default values for non-authenticated users
    RETURN QUERY SELECT false, 'none'::text, NULL::timestamp with time zone, NULL::text, false;
    RETURN;
  END IF;
  
  -- Set secure access flag to bypass RLS (only for own data)
  PERFORM set_config('app.secure_subscriber_access', 'true', true);
  
  -- Check subscription status for the authenticated user only
  RETURN QUERY
  SELECT 
    CASE 
      WHEN s.subscribed THEN true
      WHEN s.admin_granted_access THEN true  
      WHEN s.is_trial AND s.trial_end_date > NOW() THEN true
      ELSE false
    END as has_access,
    CASE
      WHEN s.subscribed THEN 'subscription'::text
      WHEN s.admin_granted_access THEN 'admin_granted'::text
      WHEN s.is_trial AND s.trial_end_date > NOW() THEN 'trial'::text
      WHEN s.is_trial AND s.trial_end_date <= NOW() THEN 'trial_expired'::text
      ELSE 'none'::text
    END as access_type,
    COALESCE(s.subscription_end, s.trial_end_date) as expires_at,
    s.subscription_tier,
    s.is_trial
  FROM public.subscribers s
  WHERE s.user_id = v_user_id;
  
  -- If no record exists, return default values
  IF NOT FOUND THEN
    RETURN QUERY SELECT false, 'none'::text, NULL::timestamp with time zone, NULL::text, false;
  END IF;
END;
$function$;