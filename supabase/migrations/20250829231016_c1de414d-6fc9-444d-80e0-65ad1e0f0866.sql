-- Final fix for extension in public schema warning
-- Drop and recreate pgcrypto in extensions schema only
DROP EXTENSION IF EXISTS pgcrypto CASCADE;

-- Create extensions schema if it doesn't exist
CREATE SCHEMA IF NOT EXISTS extensions;

-- Install pgcrypto in the extensions schema
CREATE EXTENSION IF NOT EXISTS pgcrypto SCHEMA extensions;

-- Update all remaining functions to use the extensions schema
CREATE OR REPLACE FUNCTION public.hash_email(email_address text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $$
BEGIN
  -- Create a consistent hash of the email for indexing/uniqueness
  RETURN encode(extensions.digest(lower(trim(email_address)), 'sha256'), 'hex');
END;
$$;