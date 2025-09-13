-- Create secure token management functions and migrate existing data

-- First, create secure functions for token operations
CREATE OR REPLACE FUNCTION public.store_encrypted_google_token(
  p_user_id UUID,
  p_access_token TEXT,
  p_refresh_token TEXT,
  p_token_type TEXT DEFAULT 'Bearer',
  p_scope TEXT DEFAULT '',
  p_expiry_ts TIMESTAMP WITH TIME ZONE DEFAULT NOW() + INTERVAL '1 hour'
) RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
BEGIN
  -- Security check: only allow users to store their own tokens
  IF p_user_id != auth.uid() THEN
    RAISE EXCEPTION 'Cannot store tokens for other users';
  END IF;
  
  -- Insert or update with encrypted tokens
  INSERT INTO public.google_tokens (
    user_id,
    access_token,
    refresh_token,
    access_token_encrypted,
    refresh_token_encrypted,
    token_type,
    scope,
    expiry_ts,
    created_at,
    updated_at
  ) VALUES (
    p_user_id,
    '', -- Keep empty for legacy compatibility during transition
    '', -- Keep empty for legacy compatibility during transition
    public.encrypt_sensitive_data(p_access_token, p_user_id),
    public.encrypt_sensitive_data(p_refresh_token, p_user_id),
    p_token_type,
    p_scope,
    p_expiry_ts,
    NOW(),
    NOW()
  )
  ON CONFLICT (user_id) DO UPDATE SET
    access_token = '', -- Clear plaintext
    refresh_token = '', -- Clear plaintext
    access_token_encrypted = public.encrypt_sensitive_data(p_access_token, p_user_id),
    refresh_token_encrypted = public.encrypt_sensitive_data(p_refresh_token, p_user_id),
    token_type = p_token_type,
    scope = p_scope,
    expiry_ts = p_expiry_ts,
    updated_at = NOW();
    
  RETURN TRUE;
END;
$$;

-- Create function to get decrypted tokens securely
CREATE OR REPLACE FUNCTION public.get_decrypted_google_tokens(p_user_id UUID DEFAULT auth.uid())
RETURNS TABLE(
  user_id UUID,
  access_token TEXT,
  refresh_token TEXT,
  token_type TEXT,
  scope TEXT,
  expiry_ts TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE,
  updated_at TIMESTAMP WITH TIME ZONE
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
BEGIN
  -- Security check: only allow users to get their own tokens
  IF p_user_id != auth.uid() THEN
    RAISE EXCEPTION 'Cannot access tokens for other users';
  END IF;
  
  RETURN QUERY
  SELECT 
    gt.user_id,
    COALESCE(
      public.decrypt_sensitive_data(gt.access_token_encrypted, gt.user_id),
      gt.access_token -- Fallback for non-encrypted legacy tokens
    )::TEXT as access_token,
    COALESCE(
      public.decrypt_sensitive_data(gt.refresh_token_encrypted, gt.user_id),
      gt.refresh_token -- Fallback for non-encrypted legacy tokens
    )::TEXT as refresh_token,
    gt.token_type,
    gt.scope,
    gt.expiry_ts,
    gt.created_at,
    gt.updated_at
  FROM public.google_tokens gt
  WHERE gt.user_id = p_user_id;
END;
$$;

-- Migrate existing tokens to encrypted format
-- This will encrypt any existing plaintext tokens
DO $$
DECLARE
  token_record RECORD;
BEGIN
  FOR token_record IN 
    SELECT user_id, access_token, refresh_token, token_type, scope, expiry_ts
    FROM public.google_tokens 
    WHERE access_token_encrypted IS NULL OR refresh_token_encrypted IS NULL
  LOOP
    -- Only encrypt if there are actual token values
    IF token_record.access_token IS NOT NULL AND token_record.access_token != '' THEN
      UPDATE public.google_tokens 
      SET 
        access_token_encrypted = public.encrypt_sensitive_data(token_record.access_token, token_record.user_id),
        refresh_token_encrypted = public.encrypt_sensitive_data(token_record.refresh_token, token_record.user_id)
      WHERE user_id = token_record.user_id;
      
      RAISE NOTICE 'Encrypted tokens for user: %', token_record.user_id;
    END IF;
  END LOOP;
END;
$$;