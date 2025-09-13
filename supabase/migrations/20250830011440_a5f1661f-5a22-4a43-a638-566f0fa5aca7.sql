-- Fix Function Search Path Security Issues
-- Set proper search_path for all subscriber security functions

-- Fix enforce_subscriber_data_encryption function
CREATE OR REPLACE FUNCTION public.enforce_subscriber_data_encryption()
RETURNS TRIGGER 
LANGUAGE plpgsql 
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  caller_role text;
BEGIN
  caller_role := coalesce(
    current_setting('request.jwt.claims', true)::json->>'role',
    'authenticated'
  );
  
  -- Force clear any sensitive plaintext data (except for service role operations)
  IF caller_role != 'service_role' THEN
    -- Clear plaintext sensitive fields
    NEW.email := NULL;
    NEW.stripe_customer_id := NULL;
    
    -- Ensure we have encrypted versions if sensitive data is being set
    IF (TG_OP = 'INSERT' OR TG_OP = 'UPDATE') AND NEW.user_id IS NOT NULL THEN
      -- If no encrypted email but we had plaintext, this should be handled by secure functions
      IF NEW.email_encrypted IS NULL AND OLD IS NOT NULL AND OLD.email IS NOT NULL THEN
        NEW.email_encrypted := public.encrypt_sensitive_data(OLD.email, NEW.user_id);
      END IF;
      
      -- Same for Stripe customer ID
      IF NEW.stripe_customer_id_encrypted IS NULL AND OLD IS NOT NULL AND OLD.stripe_customer_id IS NOT NULL THEN
        NEW.stripe_customer_id_encrypted := public.encrypt_sensitive_data(OLD.stripe_customer_id, NEW.user_id);
      END IF;
    END IF;
  END IF;
  
  -- Log all access to sensitive data
  INSERT INTO public.subscription_audit_log (
    user_id,
    action,
    record_id,
    old_values,
    new_values,
    performed_by,
    performed_at,
    table_name
  ) VALUES (
    COALESCE(NEW.user_id, OLD.user_id),
    'ENFORCE_ENCRYPTION_' || TG_OP,
    COALESCE(NEW.id, OLD.id),
    CASE WHEN TG_OP IN ('UPDATE', 'DELETE') THEN 
      jsonb_build_object(
        'had_plaintext_email', OLD.email IS NOT NULL,
        'had_encrypted_email', OLD.email_encrypted IS NOT NULL,
        'had_plaintext_customer_id', OLD.stripe_customer_id IS NOT NULL,
        'had_encrypted_customer_id', OLD.stripe_customer_id_encrypted IS NOT NULL
      )
    ELSE NULL END,
    CASE WHEN TG_OP IN ('INSERT', 'UPDATE') THEN 
      jsonb_build_object(
        'has_encrypted_email', NEW.email_encrypted IS NOT NULL,
        'has_encrypted_customer_id', NEW.stripe_customer_id_encrypted IS NOT NULL,
        'plaintext_cleared', true
      )
    ELSE NULL END,
    auth.uid(),
    NOW(),
    'subscribers'
  );
  
  RETURN NEW;
END;
$$;

-- Fix get_decrypted_subscriber_data function
CREATE OR REPLACE FUNCTION public.get_decrypted_subscriber_data(p_user_id uuid)
RETURNS TABLE(
  user_id uuid,
  email_address text,
  stripe_customer_id text,
  subscribed boolean,
  subscription_tier text,
  subscription_end timestamp with time zone,
  is_trial boolean,
  trial_start_date timestamp with time zone,
  trial_end_date timestamp with time zone,
  admin_granted_access boolean
) 
LANGUAGE plpgsql 
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  caller_role TEXT;
BEGIN
  -- Only service role can decrypt sensitive data
  caller_role := coalesce(
    current_setting('request.jwt.claims', true)::json->>'role',
    'authenticated'
  );
  
  IF caller_role != 'service_role' THEN
    RAISE EXCEPTION 'Access denied: Service role required for sensitive data decryption';
  END IF;
  
  -- Log this access
  INSERT INTO public.subscription_audit_log (
    user_id,
    action,
    performed_by,
    performed_at,
    table_name
  ) VALUES (
    p_user_id,
    'DECRYPT_SUBSCRIBER_DATA',
    auth.uid(),
    NOW(),
    'subscribers'
  );
  
  RETURN QUERY
  SELECT 
    s.user_id,
    CASE 
      WHEN s.email_encrypted IS NOT NULL THEN 
        public.decrypt_sensitive_data(s.email_encrypted, s.user_id)
      ELSE NULL
    END::text as email_address,
    CASE 
      WHEN s.stripe_customer_id_encrypted IS NOT NULL THEN 
        public.decrypt_sensitive_data(s.stripe_customer_id_encrypted, s.user_id)
      ELSE NULL
    END::text as stripe_customer_id,
    s.subscribed,
    s.subscription_tier,
    s.subscription_end,
    s.is_trial,
    s.trial_start_date,
    s.trial_end_date,
    s.admin_granted_access
  FROM public.subscribers s
  WHERE s.user_id = p_user_id;
END;
$$;

-- Fix upsert_encrypted_subscriber function
CREATE OR REPLACE FUNCTION public.upsert_encrypted_subscriber(
  p_user_id uuid,
  p_email text,
  p_stripe_customer_id text DEFAULT NULL,
  p_subscribed boolean DEFAULT false,
  p_subscription_tier text DEFAULT NULL,
  p_subscription_end timestamp with time zone DEFAULT NULL,
  p_is_trial boolean DEFAULT false,
  p_trial_start_date timestamp with time zone DEFAULT NULL,
  p_trial_end_date timestamp with time zone DEFAULT NULL,
  p_admin_granted_access boolean DEFAULT false
) RETURNS uuid
LANGUAGE plpgsql 
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_subscriber_id uuid;
  v_encrypted_email text;
  v_encrypted_customer_id text;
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
  v_encrypted_email := CASE 
    WHEN p_email IS NOT NULL THEN 
      public.encrypt_sensitive_data(p_email, p_user_id)
    ELSE NULL 
  END;
  
  v_encrypted_customer_id := CASE 
    WHEN p_stripe_customer_id IS NOT NULL THEN 
      public.encrypt_sensitive_data(p_stripe_customer_id, p_user_id)
    ELSE NULL 
  END;
  
  -- Insert or update with only encrypted sensitive data
  INSERT INTO public.subscribers (
    user_id,
    email, -- Will be cleared by trigger
    stripe_customer_id, -- Will be cleared by trigger
    email_encrypted,
    stripe_customer_id_encrypted,
    subscribed,
    subscription_tier,
    subscription_end,
    is_trial,
    trial_start_date,
    trial_end_date,
    admin_granted_access,
    updated_at,
    created_at
  ) VALUES (
    p_user_id,
    NULL, -- Force NULL for security
    NULL, -- Force NULL for security
    v_encrypted_email,
    v_encrypted_customer_id,
    p_subscribed,
    p_subscription_tier,
    p_subscription_end,
    p_is_trial,
    p_trial_start_date,
    p_trial_end_date,
    p_admin_granted_access,
    NOW(),
    NOW()
  )
  ON CONFLICT (user_id) DO UPDATE SET
    email = NULL, -- Force clear plaintext
    stripe_customer_id = NULL, -- Force clear plaintext
    email_encrypted = v_encrypted_email,
    stripe_customer_id_encrypted = v_encrypted_customer_id,
    subscribed = p_subscribed,
    subscription_tier = p_subscription_tier,
    subscription_end = p_subscription_end,
    is_trial = p_is_trial,
    trial_start_date = p_trial_start_date,
    trial_end_date = p_trial_end_date,
    admin_granted_access = p_admin_granted_access,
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
    'ENCRYPTED_UPSERT',
    v_subscriber_id,
    auth.uid(),
    NOW(),
    'subscribers'
  );
  
  RETURN v_subscriber_id;
END;
$$;