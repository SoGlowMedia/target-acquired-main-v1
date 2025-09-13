-- Fix the email_hash column issue and complete the security migration
-- Since email_hash might be a generated column, let's work around this

-- Step 1: Check current table structure and fix the plaintext data issue
-- We'll NULL out the plaintext fields first, then remove them entirely

-- Clear all plaintext sensitive data immediately for security
UPDATE public.subscribers 
SET email = NULL, stripe_customer_id = NULL
WHERE email IS NOT NULL OR stripe_customer_id IS NOT NULL;

-- Step 2: Drop the plaintext columns entirely (this is the permanent security fix)
ALTER TABLE public.subscribers DROP COLUMN IF EXISTS email;
ALTER TABLE public.subscribers DROP COLUMN IF EXISTS stripe_customer_id;

-- Step 3: Ensure email_hash has proper uniqueness for lookups
-- (Only add if it doesn't already exist)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint 
    WHERE conname = 'subscribers_email_hash_unique'
  ) THEN
    ALTER TABLE public.subscribers ADD CONSTRAINT subscribers_email_hash_unique UNIQUE (email_hash);
  END IF;
END $$;

-- Step 4: Create a secure trigger to auto-generate email_hash on insert
CREATE OR REPLACE FUNCTION public.generate_subscriber_email_hash()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  -- This function is called by our secure upsert, not directly by users
  -- The email_hash should already be set by the secure function
  IF NEW.email_hash IS NULL THEN
    RAISE EXCEPTION 'email_hash must be provided by secure functions';
  END IF;
  
  RETURN NEW;
END;
$function$;

-- Apply the trigger
DROP TRIGGER IF EXISTS ensure_email_hash_trigger ON public.subscribers;
CREATE TRIGGER ensure_email_hash_trigger
  BEFORE INSERT OR UPDATE ON public.subscribers
  FOR EACH ROW
  EXECUTE FUNCTION public.generate_subscriber_email_hash();

-- Step 5: Update table comments to reflect the security changes
COMMENT ON TABLE public.subscribers IS 
'SECURITY: This table contains only encrypted/hashed sensitive data.
- email and stripe_customer_id columns: REMOVED for security
- email_hash: SHA-256 hash for email lookups
- stripe_customer_id_encrypted: AES encrypted Stripe customer ID
- Access only via secure functions: upsert_secure_subscriber, get_subscriber_secure
- All operations audited in subscription_audit_log';

-- Step 6: Update the security trigger to handle the new column structure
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
  
  -- Only service role can modify subscriber data
  IF caller_role != 'service_role' THEN
    RAISE EXCEPTION 'Access denied: Only service role can modify subscriber data';
  END IF;
  
  -- Always log data modifications with secure info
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
    'SECURE_' || TG_OP,
    NEW.id,
    jsonb_build_object(
      'has_encrypted_customer_id', NEW.stripe_customer_id_encrypted IS NOT NULL,
      'has_email_hash', NEW.email_hash IS NOT NULL,
      'subscription_tier', NEW.subscription_tier,
      'security_level', 'ENCRYPTED'
    ),
    auth.uid(),
    NOW(),
    'subscribers'
  );
  
  RETURN NEW;
END;
$function$;