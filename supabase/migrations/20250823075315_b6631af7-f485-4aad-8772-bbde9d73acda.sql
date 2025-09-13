-- Add encrypted field for service_config and helper functions for integrations table
ALTER TABLE public.integrations 
ADD COLUMN IF NOT EXISTS service_config_encrypted text;

-- Create function to encrypt service_config JSONB data
CREATE OR REPLACE FUNCTION public.encrypt_service_config(
  config_data jsonb,
  user_context uuid DEFAULT auth.uid()
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
BEGIN
  -- Validate input
  IF config_data IS NULL THEN
    RETURN NULL;
  END IF;
  
  IF user_context IS NULL THEN
    RAISE EXCEPTION 'User context required for encryption';
  END IF;
  
  -- Convert JSONB to text and encrypt
  RETURN public.encrypt_sensitive_data(config_data::text, user_context);
END;
$$;

-- Create function to decrypt service_config data
CREATE OR REPLACE FUNCTION public.decrypt_service_config(
  encrypted_data text,
  user_context uuid DEFAULT auth.uid()
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
DECLARE
  decrypted_text text;
BEGIN
  -- Validate input
  IF encrypted_data IS NULL OR encrypted_data = '' THEN
    RETURN '{}'::jsonb;
  END IF;
  
  IF user_context IS NULL THEN
    RAISE EXCEPTION 'User context required for decryption';
  END IF;
  
  -- Decrypt and convert back to JSONB
  decrypted_text := public.decrypt_sensitive_data(encrypted_data, user_context);
  
  IF decrypted_text IS NULL THEN
    RETURN '{}'::jsonb;
  END IF;
  
  -- Safely parse JSON, return empty object if parsing fails
  BEGIN
    RETURN decrypted_text::jsonb;
  EXCEPTION WHEN OTHERS THEN
    RETURN '{}'::jsonb;
  END;
END;
$$;

-- Create function to store encrypted integration config
CREATE OR REPLACE FUNCTION public.store_encrypted_integration_config(
  p_user_id uuid,
  p_service_name text,
  p_service_config jsonb,
  p_is_active boolean DEFAULT true
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
DECLARE
  integration_id uuid;
BEGIN
  -- Security check: only allow users to store their own integrations
  IF p_user_id != auth.uid() THEN
    RAISE EXCEPTION 'Cannot store integrations for other users';
  END IF;
  
  -- Insert or update with encrypted config
  INSERT INTO public.integrations (
    user_id,
    service_name,
    service_config,
    service_config_encrypted,
    is_active,
    sync_status,
    created_at,
    updated_at
  ) VALUES (
    p_user_id,
    '{}'::jsonb, -- Keep empty for legacy compatibility during transition
    public.encrypt_service_config(p_service_config, p_user_id),
    p_is_active,
    'pending',
    NOW(),
    NOW()
  )
  ON CONFLICT (user_id, service_name) DO UPDATE SET
    service_config = '{}'::jsonb, -- Clear plaintext
    service_config_encrypted = public.encrypt_service_config(p_service_config, p_user_id),
    is_active = p_is_active,
    updated_at = NOW()
  RETURNING id INTO integration_id;
    
  RETURN integration_id;
END;
$$;

-- Create function to get decrypted integration configs (for service role only)
CREATE OR REPLACE FUNCTION public.get_decrypted_integration_configs(p_user_id uuid DEFAULT auth.uid())
RETURNS TABLE(
  id uuid,
  user_id uuid,
  service_name text,
  service_config jsonb,
  is_active boolean,
  sync_status text,
  last_sync_at timestamp with time zone,
  created_at timestamp with time zone,
  updated_at timestamp with time zone
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
DECLARE
  caller_role TEXT;
BEGIN
  -- Check if caller has service role
  caller_role := coalesce(
    current_setting('request.jwt.claims', true)::json->>'role',
    'authenticated'
  );
  
  IF caller_role != 'service_role' THEN
    RAISE EXCEPTION 'Access denied: service role required for config decryption';
  END IF;
  
  -- Security check: service role can access any user's configs
  IF caller_role = 'service_role' AND p_user_id IS NULL THEN
    RAISE EXCEPTION 'User ID required';
  END IF;
  
  RETURN QUERY
  SELECT 
    i.id,
    i.user_id,
    i.service_name,
    COALESCE(
      public.decrypt_service_config(i.service_config_encrypted, i.user_id),
      i.service_config -- Fallback for non-encrypted legacy configs
    ) as service_config,
    i.is_active,
    i.sync_status,
    i.last_sync_at,
    i.created_at,
    i.updated_at
  FROM public.integrations i
  WHERE i.user_id = p_user_id;
END;
$$;

-- Create function to get integration status (safe for regular users)
CREATE OR REPLACE FUNCTION public.get_integration_status(p_user_id uuid DEFAULT auth.uid())
RETURNS TABLE(
  id uuid,
  user_id uuid,
  service_name text,
  is_active boolean,
  sync_status text,
  last_sync_at timestamp with time zone,
  created_at timestamp with time zone,
  updated_at timestamp with time zone
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
BEGIN
  -- Security check: only allow users to get their own integration status
  IF p_user_id != auth.uid() THEN
    RAISE EXCEPTION 'Cannot access integration status for other users';
  END IF;
  
  RETURN QUERY
  SELECT 
    i.id,
    i.user_id,
    i.service_name,
    i.is_active,
    i.sync_status,
    i.last_sync_at,
    i.created_at,
    i.updated_at
  FROM public.integrations i
  WHERE i.user_id = p_user_id;
END;
$$;