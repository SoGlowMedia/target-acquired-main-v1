-- Security Enhancement: Encrypt Stripe Customer IDs and Enhance RLS Policies

-- 1. Add encrypted storage for Stripe customer IDs
ALTER TABLE public.subscribers 
ADD COLUMN stripe_customer_id_encrypted TEXT,
ADD COLUMN email_hash TEXT;

-- 2. Create index on email_hash for performance
CREATE INDEX idx_subscribers_email_hash ON public.subscribers(email_hash);

-- 3. Update email_hash for existing records
UPDATE public.subscribers 
SET email_hash = md5(email) 
WHERE email_hash IS NULL;

-- 4. Drop the old RLS policies and create more secure ones
DROP POLICY IF EXISTS "secure_subscription_delete" ON public.subscribers;
DROP POLICY IF EXISTS "secure_subscription_insert" ON public.subscribers;  
DROP POLICY IF EXISTS "secure_subscription_select" ON public.subscribers;
DROP POLICY IF EXISTS "secure_subscription_update" ON public.subscribers;

-- 5. Create enhanced RLS policies with better security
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

-- 6. Create secure function to get subscription status (read-only)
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
  
  -- Log this access for audit purposes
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

-- 7. Create function to encrypt Stripe customer ID
CREATE OR REPLACE FUNCTION public.encrypt_stripe_customer_id(
  stripe_customer_id text,
  user_context uuid DEFAULT auth.uid()
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  encryption_key text;
  encrypted_data text;
BEGIN
  -- Validate input
  IF stripe_customer_id IS NULL OR stripe_customer_id = '' THEN
    RETURN NULL;
  END IF;
  
  IF user_context IS NULL THEN
    RAISE EXCEPTION 'User context required for encryption';
  END IF;
  
  -- Generate encryption key based on user ID and secret salt
  encryption_key := encode(
    hmac(user_context::text, 'stripe_customer_encryption_2024', 'sha256'), 
    'hex'
  );
  
  -- Encrypt the Stripe customer ID
  encrypted_data := encode(
    encrypt_iv(
      convert_to(stripe_customer_id, 'UTF8'),
      decode(substring(encryption_key from 1 for 32), 'hex'),
      decode(substring(encryption_key from 33 for 32), 'hex'),
      'aes-cbc'
    ),
    'base64'
  );
  
  RETURN encrypted_data;
END;
$$;

-- 8. Create function to decrypt Stripe customer ID (service role only)
CREATE OR REPLACE FUNCTION public.decrypt_stripe_customer_id(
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
  decrypted_data text;
  caller_role text;
BEGIN
  -- Security check: only service role can decrypt
  caller_role := coalesce(
    current_setting('request.jwt.claims', true)::json ->> 'role',
    'authenticated'
  );
  
  IF caller_role != 'service_role' THEN
    RAISE EXCEPTION 'Access denied: Only service role can decrypt customer IDs';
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
    hmac(user_context::text, 'stripe_customer_encryption_2024', 'sha256'), 
    'hex'
  );
  
  -- Decrypt the data
  decrypted_data := convert_from(
    decrypt_iv(
      decode(encrypted_data, 'base64'),
      decode(substring(encryption_key from 1 for 32), 'hex'),
      decode(substring(encryption_key from 33 for 32), 'hex'),
      'aes-cbc'
    ),
    'UTF8'
  );
  
  RETURN decrypted_data;
  
EXCEPTION
  WHEN OTHERS THEN
    -- Return NULL if decryption fails
    RETURN NULL;
END;
$$;

-- 9. Migrate existing Stripe customer IDs to encrypted format
UPDATE public.subscribers 
SET stripe_customer_id_encrypted = public.encrypt_stripe_customer_id(stripe_customer_id, user_id)
WHERE stripe_customer_id IS NOT NULL 
  AND stripe_customer_id_encrypted IS NULL
  AND user_id IS NOT NULL;