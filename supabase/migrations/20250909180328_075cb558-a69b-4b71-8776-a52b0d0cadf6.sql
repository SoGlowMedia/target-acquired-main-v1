-- Fix the admin_grant_free_access function to work with the new encrypted schema
CREATE OR REPLACE FUNCTION public.admin_grant_free_access(p_target_user_id uuid, p_target_email text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_email_hash text;
BEGIN
  -- Create email hash for lookup
  v_email_hash := public.hash_email(p_target_email);
  
  -- Insert or update subscription record directly (bypassing complex encrypted upsert)
  INSERT INTO public.subscribers (
    user_id,
    email_hash,
    email_encrypted,
    subscribed,
    subscription_tier,
    admin_granted_access,
    admin_granted_by,
    admin_granted_at,
    updated_at,
    created_at
  ) VALUES (
    p_target_user_id,
    v_email_hash,
    public.encrypt_sensitive_data(p_target_email, p_target_user_id),
    false,
    'Free',
    true,
    auth.uid(),
    NOW(),
    NOW(),
    NOW()
  )
  ON CONFLICT (user_id) DO UPDATE SET
    email_hash = v_email_hash,
    email_encrypted = public.encrypt_sensitive_data(p_target_email, p_target_user_id),
    subscription_tier = 'Free',
    admin_granted_access = true,
    admin_granted_by = auth.uid(),
    admin_granted_at = NOW(),
    updated_at = NOW();
  
  RETURN true;
END;
$$;

-- Update upsert_secure_subscriber to fix the signature and column references
CREATE OR REPLACE FUNCTION public.upsert_secure_subscriber(
  p_user_id uuid, 
  p_email text, 
  p_stripe_customer_id text DEFAULT NULL::text, 
  p_subscribed boolean DEFAULT false, 
  p_subscription_tier text DEFAULT NULL::text, 
  p_subscription_end timestamp with time zone DEFAULT NULL::timestamp with time zone, 
  p_is_trial boolean DEFAULT false, 
  p_trial_start_date timestamp with time zone DEFAULT NULL::timestamp with time zone, 
  p_trial_end_date timestamp with time zone DEFAULT NULL::timestamp with time zone
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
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
$$;