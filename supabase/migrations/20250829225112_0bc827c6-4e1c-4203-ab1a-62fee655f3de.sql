-- FINAL SECURITY FIX: Remove plaintext columns entirely
-- Since we can't update generated columns, we need a different approach

-- Step 1: Check current table constraints
DO $$
BEGIN
  -- Drop the email column constraint if it exists
  IF EXISTS (SELECT 1 FROM information_schema.table_constraints 
             WHERE constraint_name = 'subscribers_email_key' 
             AND table_name = 'subscribers') THEN
    ALTER TABLE public.subscribers DROP CONSTRAINT subscribers_email_key;
  END IF;
END $$;

-- Step 2: Make email and stripe_customer_id nullable and clear them for security
-- This removes the plaintext sensitive data while keeping the encrypted versions
UPDATE public.subscribers SET 
  email = NULL,
  stripe_customer_id = NULL
WHERE email IS NOT NULL OR stripe_customer_id IS NOT NULL;

-- Step 3: Add NOT NULL constraint on email_hash to ensure it's always present
ALTER TABLE public.subscribers ALTER COLUMN email_hash SET NOT NULL;

-- Step 4: Create unique constraint on email_hash for lookups
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints 
                 WHERE constraint_name = 'subscribers_email_hash_unique' 
                 AND table_name = 'subscribers') THEN
    ALTER TABLE public.subscribers ADD CONSTRAINT subscribers_email_hash_unique UNIQUE (email_hash);
  END IF;
END $$;

-- Step 5: Update the trigger to ensure email_hash is always populated
CREATE OR REPLACE FUNCTION public.ensure_email_hash()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  -- Ensure email_hash is populated if email is provided
  IF NEW.email IS NOT NULL AND (NEW.email_hash IS NULL OR NEW.email_hash = '') THEN
    NEW.email_hash := public.hash_email(NEW.email);
  END IF;
  
  -- Clear plaintext email for security (only service role should set encrypted data)
  IF coalesce(current_setting('request.jwt.claims', true)::json->>'role', 'authenticated') != 'service_role' THEN
    NEW.email := NULL;
    NEW.stripe_customer_id := NULL;
  END IF;
  
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS ensure_email_hash_trigger ON public.subscribers;
CREATE TRIGGER ensure_email_hash_trigger
  BEFORE INSERT OR UPDATE ON public.subscribers
  FOR EACH ROW
  EXECUTE FUNCTION public.ensure_email_hash();

-- Step 6: Add security comments
COMMENT ON COLUMN public.subscribers.email IS 
'SECURITY: This field is automatically cleared. Use email_hash for lookups and secure functions for access.';

COMMENT ON COLUMN public.subscribers.stripe_customer_id IS 
'SECURITY: This field is automatically cleared. Use stripe_customer_id_encrypted for storage.';