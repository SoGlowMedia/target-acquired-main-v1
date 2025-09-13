-- Implement Field-Level Encryption for Google OAuth Tokens
-- Create secure encryption functions for sensitive token data

-- First, enable the pgcrypto extension for encryption functions
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Create a secure function to encrypt sensitive data
-- Using AES encryption with a key derived from user context
CREATE OR REPLACE FUNCTION public.encrypt_sensitive_data(data_to_encrypt TEXT, user_context UUID DEFAULT auth.uid())
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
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
  -- In production, you would use a proper key management system
  encryption_key := encode(
    hmac(user_context::TEXT, 'oauth_token_encryption_salt_2024', 'sha256'), 
    'hex'
  );
  
  -- Encrypt the data using AES
  encrypted_data := encode(
    encrypt_iv(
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

-- Create a secure function to decrypt sensitive data
CREATE OR REPLACE FUNCTION public.decrypt_sensitive_data(encrypted_data TEXT, user_context UUID DEFAULT auth.uid())
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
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
    hmac(user_context::TEXT, 'oauth_token_encryption_salt_2024', 'sha256'), 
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
    -- Return NULL if decryption fails (invalid key/data)
    RETURN NULL;
END;
$$;

-- Create a secure view for accessing decrypted tokens
CREATE OR REPLACE VIEW public.decrypted_google_tokens AS
SELECT 
  user_id,
  public.decrypt_sensitive_data(access_token_encrypted, user_id) as access_token,
  public.decrypt_sensitive_data(refresh_token_encrypted, user_id) as refresh_token,
  token_type,
  scope,
  expiry_ts,
  created_at,
  updated_at
FROM public.google_tokens
WHERE user_id = auth.uid(); -- RLS protection built into view

-- Add RLS to the view
ALTER VIEW public.decrypted_google_tokens ENABLE ROW LEVEL SECURITY;

-- Create policy for the decrypted view
CREATE POLICY "Users can decrypt their own tokens" ON public.decrypted_google_tokens
FOR SELECT USING (auth.uid() = user_id);

-- Add encrypted columns to store encrypted token data
ALTER TABLE public.google_tokens 
ADD COLUMN IF NOT EXISTS access_token_encrypted TEXT,
ADD COLUMN IF NOT EXISTS refresh_token_encrypted TEXT;