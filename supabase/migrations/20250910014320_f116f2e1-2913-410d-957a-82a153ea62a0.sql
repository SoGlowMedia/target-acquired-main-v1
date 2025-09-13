-- Fix remaining trigger functions that reference non-existent columns
-- This addresses the 42703 error: record "new" has no field "email" and "stripe_customer_id"

-- Update enforce_subscriber_data_encryption function to work with encrypted schema
CREATE OR REPLACE FUNCTION public.enforce_subscriber_data_encryption()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  caller_role text;
BEGIN
  caller_role := coalesce(
    current_setting('request.jwt.claims', true)::json->>'role',
    'authenticated'
  );
  
  -- For encrypted schema, we only work with encrypted fields
  -- No need to clear plaintext fields as they no longer exist
  
  -- Log encryption enforcement
  INSERT INTO public.subscription_audit_log (
    user_id,
    action,
    record_id,
    new_values,
    performed_by,
    performed_at,
    table_name
  ) VALUES (
    NEW.user_id,
    'ENCRYPTION_ENFORCED',
    NEW.id,
    jsonb_build_object(
      'has_encrypted_customer_id', NEW.stripe_customer_id_encrypted IS NOT NULL,
      'has_encrypted_email', NEW.email_encrypted IS NOT NULL,
      'caller_role', caller_role
    ),
    auth.uid(),
    NOW(),
    'subscribers'
  );
  
  RETURN NEW;
END;
$function$;

-- Update subscribers_encrypt_sensitive_columns function for encrypted schema
CREATE OR REPLACE FUNCTION public.subscribers_encrypt_sensitive_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  caller_role text;
BEGIN
  caller_role := coalesce(
    current_setting('request.jwt.claims', true)::json->>'role',
    'authenticated'
  );
  
  -- In encrypted schema, sensitive data should already be encrypted
  -- This function now serves as a validation checkpoint
  
  -- Ensure encrypted fields are present for non-service role operations
  IF caller_role != 'service_role' THEN
    -- Validation: encrypted email should be present if user_id is set
    IF NEW.user_id IS NOT NULL AND NEW.email_encrypted IS NULL THEN
      RAISE EXCEPTION 'Encrypted email is required for subscription records';
    END IF;
  END IF;
  
  -- Log encryption validation
  INSERT INTO public.subscription_audit_log (
    user_id,
    action,
    record_id,
    new_values,
    performed_by,
    performed_at,
    table_name
  ) VALUES (
    NEW.user_id,
    'ENCRYPTION_VALIDATED',
    NEW.id,
    jsonb_build_object(
      'has_encrypted_customer_id', NEW.stripe_customer_id_encrypted IS NOT NULL,
      'has_encrypted_email', NEW.email_encrypted IS NOT NULL,
      'has_email_hash', NEW.email_hash IS NOT NULL,
      'caller_role', caller_role
    ),
    auth.uid(),
    NOW(),
    'subscribers'
  );
  
  RETURN NEW;
END;
$function$;