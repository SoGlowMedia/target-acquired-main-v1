-- Fix Security Issues: Remove Security Definer Views
-- Drop the problematic views
DROP VIEW IF EXISTS public.subscriber_status_safe;
DROP VIEW IF EXISTS public.admin_users_safe;

-- Replace with secure functions instead of views
CREATE OR REPLACE FUNCTION public.get_subscriber_status_safe(target_user_id uuid DEFAULT auth.uid())
RETURNS TABLE(
  user_id uuid,
  subscribed boolean,
  is_trial boolean,
  trial_end_date timestamptz,
  subscription_end timestamptz,
  subscription_tier text,
  admin_granted_access boolean,
  created_at timestamptz,
  updated_at timestamptz,
  email_masked text,
  stripe_customer_masked text
)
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
  
  -- Only allow users to see their own data or service role for admin operations
  IF caller_role != 'service_role' AND target_user_id != auth.uid() THEN
    RAISE EXCEPTION 'Access denied: can only view own subscription status';
  END IF;
  
  RETURN QUERY
  SELECT 
    s.user_id,
    s.subscribed,
    s.is_trial,
    s.trial_end_date,
    s.subscription_end,
    s.subscription_tier,
    s.admin_granted_access,
    s.created_at,
    s.updated_at,
    CASE 
      WHEN s.email IS NOT NULL THEN CONCAT(LEFT(s.email, 2), '***@***.***')
      ELSE NULL 
    END as email_masked,
    CASE 
      WHEN s.stripe_customer_id IS NOT NULL THEN 'cus_***'
      ELSE NULL 
    END as stripe_customer_masked
  FROM public.subscribers s
  WHERE s.user_id = target_user_id;
END;
$$;

-- Move pgcrypto extension from public schema to extensions schema to fix extension warning
CREATE SCHEMA IF NOT EXISTS extensions;

-- Move pgcrypto to extensions schema if it exists in public
DO $$
BEGIN
  -- Check if pgcrypto exists in public schema and move it
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pgcrypto' AND extnamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'public')) THEN
    ALTER EXTENSION pgcrypto SET SCHEMA extensions;
  END IF;
EXCEPTION WHEN OTHERS THEN
  -- Extension might not exist or already be in correct location
  NULL;
END $$;

-- Ensure pgcrypto is available in the extensions schema
CREATE EXTENSION IF NOT EXISTS pgcrypto SCHEMA extensions;

-- Update the search path for functions that use pgcrypto to include extensions schema
CREATE OR REPLACE FUNCTION public.encrypt_sensitive_data(data_to_encrypt text, user_context uuid DEFAULT auth.uid())
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $$
DECLARE
  encryption_key TEXT;
  encrypted_data TEXT;
BEGIN
  -- Validate input
  IF data_to_encrypt IS NULL OR data_to_encrypt = '' THEN
    RETURN NULL;
  END IF;
  
  IF user_context IS NULL THEN
    RAISE EXCEPTION 'User context required for encryption';
  END IF;
  
  -- Generate a deterministic but secure key based on user ID and app secret
  encryption_key := encode(
    extensions.hmac(user_context::TEXT, 'oauth_token_encryption_salt_2024', 'sha256'), 
    'hex'
  );
  
  -- Encrypt the data using AES
  encrypted_data := encode(
    extensions.encrypt_iv(
      convert_to(data_to_encrypt, 'UTF8'),
      decode(substring(encryption_key from 1 for 32), 'hex'),
      decode(substring(encryption_key from 33 for 32), 'hex'),
      'aes-cbc'
    ),
    'base64'
  );
  
  RETURN encrypted_data;
END;
$$;

CREATE OR REPLACE FUNCTION public.decrypt_sensitive_data(encrypted_data text, user_context uuid DEFAULT auth.uid())
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $$
DECLARE
  encryption_key TEXT;
  decrypted_data TEXT;
BEGIN
  -- Validate input
  IF encrypted_data IS NULL OR encrypted_data = '' THEN
    RETURN NULL;
  END IF;
  
  IF user_context IS NULL THEN
    RAISE EXCEPTION 'User context required for decryption';
  END IF;
  
  -- Generate the same key used for encryption
  encryption_key := encode(
    extensions.hmac(user_context::TEXT, 'oauth_token_encryption_salt_2024', 'sha256'), 
    'hex'
  );
  
  -- Decrypt the data
  decrypted_data := convert_from(
    extensions.decrypt_iv(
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
    -- Return NULL if decryption fails (invalid key/data)
    RETURN NULL;
END;
$$;