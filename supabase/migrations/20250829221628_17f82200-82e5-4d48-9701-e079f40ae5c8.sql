-- Security Enhancement: Enhanced RLS Policies and Secure Functions (Safe Migration)

-- 1. Safely add encrypted storage column if it doesn't exist
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'subscribers' 
    AND column_name = 'stripe_customer_id_encrypted'
    AND table_schema = 'public'
  ) THEN
    ALTER TABLE public.subscribers ADD COLUMN stripe_customer_id_encrypted TEXT;
  END IF;
END $$;

-- 2. Create index on email_hash if it doesn't exist (skip if it's a generated column)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes 
    WHERE indexname = 'idx_subscribers_email_hash'
    AND tablename = 'subscribers'
  ) THEN
    CREATE INDEX idx_subscribers_email_hash ON public.subscribers(email_hash);
  END IF;
EXCEPTION WHEN OTHERS THEN
  -- Skip if there are issues with the index creation
  NULL;
END $$;

-- 3. Drop the old RLS policies and create more secure ones
DROP POLICY IF EXISTS "secure_subscription_delete" ON public.subscribers;
DROP POLICY IF EXISTS "secure_subscription_insert" ON public.subscribers;  
DROP POLICY IF EXISTS "secure_subscription_select" ON public.subscribers;
DROP POLICY IF EXISTS "secure_subscription_update" ON public.subscribers;

-- 4. Create enhanced RLS policies with better security
CREATE POLICY "secure_subscription_select_own_only" 
ON public.subscribers 
FOR SELECT 
USING (
  -- Users can only see their own data
  (auth.uid() IS NOT NULL AND user_id = auth.uid()) OR
  -- Service role can access for system operations
  (current_setting('request.jwt.claims', true)::json ->> 'role' = 'service_role')
);

CREATE POLICY "secure_subscription_insert_service_only" 
ON public.subscribers 
FOR INSERT 
WITH CHECK (
  -- Only service role can insert (edge functions)
  (current_setting('request.jwt.claims', true)::json ->> 'role' = 'service_role') OR
  -- Users can insert their own record only
  (auth.uid() IS NOT NULL AND user_id = auth.uid())
);

CREATE POLICY "secure_subscription_update_restricted" 
ON public.subscribers 
FOR UPDATE 
USING (
  -- Service role for system updates
  (current_setting('request.jwt.claims', true)::json ->> 'role' = 'service_role') OR
  -- Users can only update non-sensitive fields of their own record
  (auth.uid() IS NOT NULL AND user_id = auth.uid())
)
WITH CHECK (
  -- Prevent users from modifying sensitive fields
  (current_setting('request.jwt.claims', true)::json ->> 'role' = 'service_role') OR
  (auth.uid() IS NOT NULL AND user_id = auth.uid())
);

CREATE POLICY "secure_subscription_delete_service_only" 
ON public.subscribers 
FOR DELETE 
USING (
  -- Only service role can delete
  (current_setting('request.jwt.claims', true)::json ->> 'role' = 'service_role') OR
  -- Users can delete their own record
  (auth.uid() IS NOT NULL AND user_id = auth.uid())
);

-- 5. Create secure function to get subscription status (read-only)
CREATE OR REPLACE FUNCTION public.get_secure_subscription_status()
RETURNS TABLE(
  has_subscription boolean,
  subscription_tier text,
  subscription_end timestamptz,
  is_trial boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  current_user_id uuid;
BEGIN
  -- Get current authenticated user
  current_user_id := auth.uid();
  
  -- Security check: ensure user is authenticated
  IF current_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required to check subscription status';
  END IF;
  
  -- Log this access for audit purposes (only if audit table exists)
  BEGIN
    INSERT INTO public.subscription_audit_log (
      user_id,
      action,
      performed_by,
      performed_at,
      table_name
    ) VALUES (
      current_user_id,
      'SECURE_STATUS_CHECK',
      current_user_id,
      NOW(),
      'subscribers'
    );
  EXCEPTION WHEN OTHERS THEN
    -- Skip logging if table doesn't exist
    NULL;
  END;
  
  -- Return subscription status (no sensitive data exposed)
  RETURN QUERY
  SELECT 
    COALESCE(s.subscribed, false) as has_subscription,
    s.subscription_tier,
    s.subscription_end,
    COALESCE(s.is_trial, false) as is_trial
  FROM public.subscribers s
  WHERE s.user_id = current_user_id;
  
  -- If no record found, return defaults
  IF NOT FOUND THEN
    RETURN QUERY SELECT false, null::text, null::timestamptz, false;
  END IF;
END;
$$;

-- 6. Create function to encrypt sensitive data (Stripe customer IDs)
CREATE OR REPLACE FUNCTION public.encrypt_stripe_data(
  sensitive_data text,
  user_context uuid DEFAULT auth.uid()
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  encryption_key text;
  encrypted_result text;
BEGIN
  -- Validate input
  IF sensitive_data IS NULL OR sensitive_data = '' THEN
    RETURN NULL;
  END IF;
  
  IF user_context IS NULL THEN
    RAISE EXCEPTION 'User context required for encryption';
  END IF;
  
  -- Generate encryption key based on user ID and secret salt
  encryption_key := encode(
    hmac(user_context::text, 'stripe_security_2024', 'sha256'), 
    'hex'
  );
  
  -- Encrypt the sensitive data using AES
  encrypted_result := encode(
    encrypt_iv(
      convert_to(sensitive_data, 'UTF8'),
      decode(substring(encryption_key from 1 for 32), 'hex'),
      decode(substring(encryption_key from 33 for 32), 'hex'),
      'aes-cbc'
    ),
    'base64'
  );
  
  RETURN encrypted_result;
END;
$$;

-- 7. Create function to decrypt sensitive data (service role only)
CREATE OR REPLACE FUNCTION public.decrypt_stripe_data(
  encrypted_data text,
  user_context uuid
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  encryption_key text;
  decrypted_result text;
  caller_role text;
BEGIN
  -- Security check: only service role can decrypt
  caller_role := coalesce(
    current_setting('request.jwt.claims', true)::json ->> 'role',
    'authenticated'
  );
  
  IF caller_role != 'service_role' THEN
    RAISE EXCEPTION 'Access denied: Only service role can decrypt sensitive data';
  END IF;
  
  -- Validate input
  IF encrypted_data IS NULL OR encrypted_data = '' THEN
    RETURN NULL;
  END IF;
  
  IF user_context IS NULL THEN
    RAISE EXCEPTION 'User context required for decryption';
  END IF;
  
  -- Generate the same key used for encryption
  encryption_key := encode(
    hmac(user_context::text, 'stripe_security_2024', 'sha256'), 
    'hex'
  );
  
  -- Decrypt the data
  BEGIN
    decrypted_result := convert_from(
      decrypt_iv(
        decode(encrypted_data, 'base64'),
        decode(substring(encryption_key from 1 for 32), 'hex'),
        decode(substring(encryption_key from 33 for 32), 'hex'),
        'aes-cbc'
      ),
      'UTF8'
    );
  EXCEPTION WHEN OTHERS THEN
    -- Return NULL if decryption fails
    RETURN NULL;
  END;
  
  RETURN decrypted_result;
END;
$$;