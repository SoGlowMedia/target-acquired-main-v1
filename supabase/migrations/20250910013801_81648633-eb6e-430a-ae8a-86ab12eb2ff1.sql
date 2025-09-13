-- Fix trigger functions that reference non-existent columns
-- This addresses the 42703 error: record "new" has no field "email"

-- Update prevent_sensitive_data_exposure trigger function
CREATE OR REPLACE FUNCTION public.prevent_sensitive_data_exposure()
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
  
  -- Only service role can insert/update with sensitive data
  -- For non-service role, ensure encrypted fields are properly set
  -- (No need to clear plaintext fields as they no longer exist)
  
  -- Always log data modifications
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
    'TRIGGER_' || TG_OP,
    NEW.id,
    jsonb_build_object(
      'has_encrypted_customer_id', NEW.stripe_customer_id_encrypted IS NOT NULL,
      'has_email_encrypted', NEW.email_encrypted IS NOT NULL,
      'has_email_hash', NEW.email_hash IS NOT NULL,
      'subscription_tier', NEW.subscription_tier,
      'caller_role', caller_role
    ),
    auth.uid(),
    NOW(),
    'subscribers'
  );
  
  RETURN NEW;
END;
$function$;

-- Update validate_subscription_data trigger function  
CREATE OR REPLACE FUNCTION public.validate_subscription_data()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  caller_role TEXT;
BEGIN
  caller_role := coalesce(
    current_setting('request.jwt.claims', true)::json ->> 'role',
    'authenticated'
  );
  
  -- Only validate for non-service role operations
  IF caller_role != 'service_role' THEN
    -- Ensure user cannot create/update subscription for different user
    IF NEW.user_id != auth.uid() THEN
      RAISE EXCEPTION 'Cannot create or update subscription records for other users';
    END IF;
    
    -- Note: Email validation now happens in the upsert_secure_subscriber function
    -- since we're working with encrypted data
  END IF;
  
  RETURN NEW;
END;
$function$;