-- CRITICAL SECURITY FIX: Protect Customer Payment Data
-- This addresses the security vulnerability where sensitive payment data could be stolen

-- Step 1: Add encrypted columns for sensitive payment data
ALTER TABLE public.subscribers ADD COLUMN IF NOT EXISTS email_encrypted TEXT;

-- Step 2: Create secure function to encrypt and store subscriber data
CREATE OR REPLACE FUNCTION public.store_encrypted_subscriber_data(
  p_user_id uuid,
  p_email text,
  p_stripe_customer_id text DEFAULT NULL,
  p_subscribed boolean DEFAULT false,
  p_subscription_tier text DEFAULT NULL,
  p_subscription_end timestamptz DEFAULT NULL,
  p_is_trial boolean DEFAULT false,
  p_trial_start_date timestamptz DEFAULT NULL,
  p_trial_end_date timestamptz DEFAULT NULL,
  p_admin_granted_access boolean DEFAULT false
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $$
DECLARE
  caller_role text;
BEGIN
  -- Get caller role for security validation
  caller_role := coalesce(
    current_setting('request.jwt.claims', true)::json->>'role',
    'authenticated'
  );
  
  -- Only allow service role or the user themselves to store their data
  IF caller_role != 'service_role' AND p_user_id != auth.uid() THEN
    -- Log unauthorized attempt
    INSERT INTO public.subscription_audit_log (
      user_id, action, performed_by, performed_at, table_name
    ) VALUES (
      p_user_id, 'UNAUTHORIZED_SUBSCRIBER_WRITE_ATTEMPT', auth.uid(), NOW(), 'subscribers'
    );
    RAISE EXCEPTION 'Access denied: Cannot store subscription data for other users';
  END IF;
  
  -- Encrypt sensitive data before storage
  INSERT INTO public.subscribers (
    user_id,
    email,
    email_encrypted,
    stripe_customer_id,
    stripe_customer_id_encrypted,
    subscribed,
    subscription_tier,
    subscription_end,
    is_trial,
    trial_start_date,
    trial_end_date,
    admin_granted_access,
    updated_at
  ) VALUES (
    p_user_id,
    '', -- Clear plaintext email for security
    public.encrypt_sensitive_data(p_email, p_user_id),
    '', -- Clear plaintext stripe_customer_id for security
    CASE WHEN p_stripe_customer_id IS NOT NULL 
         THEN public.encrypt_sensitive_data(p_stripe_customer_id, p_user_id)
         ELSE NULL END,
    p_subscribed,
    p_subscription_tier,
    p_subscription_end,
    p_is_trial,
    p_trial_start_date,
    p_trial_end_date,
    p_admin_granted_access,
    NOW()
  )
  ON CONFLICT (user_id) DO UPDATE SET
    email = '', -- Always clear plaintext
    email_encrypted = public.encrypt_sensitive_data(p_email, p_user_id),
    stripe_customer_id = '', -- Always clear plaintext
    stripe_customer_id_encrypted = CASE WHEN p_stripe_customer_id IS NOT NULL 
                                        THEN public.encrypt_sensitive_data(p_stripe_customer_id, p_user_id)
                                        ELSE subscribers.stripe_customer_id_encrypted END,
    subscribed = p_subscribed,
    subscription_tier = p_subscription_tier,
    subscription_end = p_subscription_end,
    is_trial = p_is_trial,
    trial_start_date = p_trial_start_date,
    trial_end_date = p_trial_end_date,
    admin_granted_access = p_admin_granted_access,
    updated_at = NOW();
  
  -- Log the secure storage operation
  INSERT INTO public.subscription_audit_log (
    user_id, action, performed_by, performed_at, table_name
  ) VALUES (
    p_user_id, 'SECURE_SUBSCRIBER_DATA_STORED', auth.uid(), NOW(), 'subscribers'
  );
  
  RETURN TRUE;
END;
$$;

-- Step 3: Create secure function to retrieve subscriber data with proper decryption
CREATE OR REPLACE FUNCTION public.get_secure_subscriber_data(
  p_user_id uuid DEFAULT auth.uid(),
  p_mask_sensitive_data boolean DEFAULT true
)
RETURNS TABLE(
  user_id uuid,
  email_safe text,
  stripe_customer_id_safe text,
  subscribed boolean,
  subscription_tier text,
  subscription_end timestamptz,
  is_trial boolean,
  trial_start_date timestamptz,
  trial_end_date timestamptz,
  admin_granted_access boolean,
  created_at timestamptz,
  updated_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $$
DECLARE
  caller_role text;
  is_own_data boolean;
BEGIN
  caller_role := coalesce(
    current_setting('request.jwt.claims', true)::json->>'role',
    'authenticated'
  );
  
  is_own_data := (p_user_id = auth.uid());
  
  -- Security check: regular users can only access their own data
  IF caller_role != 'service_role' AND NOT is_own_data THEN
    -- Log unauthorized access attempt
    INSERT INTO public.subscription_audit_log (
      user_id, action, performed_by, performed_at, table_name
    ) VALUES (
      p_user_id, 'UNAUTHORIZED_SUBSCRIBER_READ_ATTEMPT', auth.uid(), NOW(), 'subscribers'
    );
    RAISE EXCEPTION 'Access denied: Cannot access subscription data for other users';
  END IF;
  
  -- Log the access for audit purposes
  INSERT INTO public.subscription_audit_log (
    user_id, action, performed_by, performed_at, table_name
  ) VALUES (
    p_user_id, 'SECURE_SUBSCRIBER_DATA_ACCESSED', auth.uid(), NOW(), 'subscribers'
  );
  
  RETURN QUERY
  SELECT 
    s.user_id,
    -- Return decrypted email only for service role or own data, otherwise mask it
    CASE 
      WHEN caller_role = 'service_role' OR (is_own_data AND NOT p_mask_sensitive_data) THEN 
        COALESCE(
          public.decrypt_sensitive_data(s.email_encrypted, s.user_id),
          s.email -- Fallback for legacy data
        )
      ELSE 
        CASE 
          WHEN s.email_encrypted IS NOT NULL OR s.email IS NOT NULL THEN 
            CONCAT(LEFT(COALESCE(
              public.decrypt_sensitive_data(s.email_encrypted, s.user_id),
              s.email
            ), 2), '***@***.**')
          ELSE NULL
        END
    END as email_safe,
    -- Return decrypted stripe_customer_id only for service role, otherwise mask it
    CASE 
      WHEN caller_role = 'service_role' THEN 
        COALESCE(
          public.decrypt_sensitive_data(s.stripe_customer_id_encrypted, s.user_id),
          s.stripe_customer_id -- Fallback for legacy data
        )
      ELSE 
        CASE 
          WHEN s.stripe_customer_id_encrypted IS NOT NULL OR s.stripe_customer_id IS NOT NULL THEN 'cus_***'
          ELSE NULL
        END
    END as stripe_customer_id_safe,
    s.subscribed,
    s.subscription_tier,
    s.subscription_end,
    s.is_trial,
    s.trial_start_date,
    s.trial_end_date,
    s.admin_granted_access,
    s.created_at,
    s.updated_at
  FROM public.subscribers s
  WHERE s.user_id = p_user_id;
END;
$$;

-- Step 4: Create trigger to ensure sensitive data is always encrypted
CREATE OR REPLACE FUNCTION public.encrypt_subscriber_sensitive_data()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $$
BEGIN
  -- Always encrypt email if provided in plaintext
  IF NEW.email IS NOT NULL AND NEW.email != '' THEN
    NEW.email_encrypted := public.encrypt_sensitive_data(NEW.email, NEW.user_id);
    NEW.email := ''; -- Clear plaintext
  END IF;
  
  -- Always encrypt stripe_customer_id if provided in plaintext
  IF NEW.stripe_customer_id IS NOT NULL AND NEW.stripe_customer_id != '' THEN
    NEW.stripe_customer_id_encrypted := public.encrypt_sensitive_data(NEW.stripe_customer_id, NEW.user_id);
    NEW.stripe_customer_id := ''; -- Clear plaintext
  END IF;
  
  -- Log the encryption operation
  INSERT INTO public.subscription_audit_log (
    user_id, action, performed_by, performed_at, table_name
  ) VALUES (
    NEW.user_id, 'SUBSCRIBER_DATA_AUTO_ENCRYPTED', auth.uid(), NOW(), 'subscribers'
  );
  
  RETURN NEW;
END;
$$;

-- Apply the trigger to the subscribers table
DROP TRIGGER IF EXISTS encrypt_subscriber_data_trigger ON public.subscribers;
CREATE TRIGGER encrypt_subscriber_data_trigger
  BEFORE INSERT OR UPDATE ON public.subscribers
  FOR EACH ROW
  EXECUTE FUNCTION public.encrypt_subscriber_sensitive_data();

-- Step 5: Clear existing plaintext sensitive data and encrypt it
UPDATE public.subscribers 
SET 
  email_encrypted = CASE 
    WHEN email IS NOT NULL AND email != '' AND email_encrypted IS NULL 
    THEN public.encrypt_sensitive_data(email, user_id)
    ELSE email_encrypted 
  END,
  stripe_customer_id_encrypted = CASE 
    WHEN stripe_customer_id IS NOT NULL AND stripe_customer_id != '' AND stripe_customer_id_encrypted IS NULL 
    THEN public.encrypt_sensitive_data(stripe_customer_id, user_id)
    ELSE stripe_customer_id_encrypted 
  END,
  email = '', -- Clear all plaintext emails
  stripe_customer_id = '' -- Clear all plaintext stripe IDs
WHERE email IS NOT NULL OR stripe_customer_id IS NOT NULL;

-- Step 6: Add indexes for performance on encrypted fields
CREATE INDEX IF NOT EXISTS idx_subscribers_user_id_secure ON public.subscribers(user_id);
CREATE INDEX IF NOT EXISTS idx_subscribers_email_hash ON public.subscribers(email_hash);

-- Step 7: Create secure cleanup function to remove old audit logs
CREATE OR REPLACE FUNCTION public.cleanup_old_subscription_audit_logs()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  deleted_count integer;
  caller_role text;
BEGIN
  caller_role := coalesce(
    current_setting('request.jwt.claims', true)::json->>'role',
    'authenticated'
  );
  
  -- Only service role can perform cleanup
  IF caller_role != 'service_role' THEN
    RAISE EXCEPTION 'Access denied: Only service role can perform audit log cleanup';
  END IF;
  
  -- Delete audit logs older than 1 year, but keep critical security events longer
  DELETE FROM public.subscription_audit_log 
  WHERE performed_at < (NOW() - INTERVAL '365 days')
    AND action NOT LIKE '%UNAUTHORIZED%'
    AND action NOT LIKE '%SECURITY%';
  
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  
  -- Log the cleanup operation
  INSERT INTO public.subscription_audit_log (
    user_id, action, performed_by, performed_at, table_name
  ) VALUES (
    NULL, 'AUDIT_LOG_CLEANUP_PERFORMED', auth.uid(), NOW(), 'subscription_audit_log'
  );
  
  RETURN deleted_count;
END;
$$;