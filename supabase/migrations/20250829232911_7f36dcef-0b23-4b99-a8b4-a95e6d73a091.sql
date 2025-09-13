
-- 1) Remove direct read access from subscribers for non-service roles
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'subscribers'
      AND policyname = 'subscribers_own_safe_read'
  ) THEN
    EXECUTE 'DROP POLICY "subscribers_own_safe_read" ON public.subscribers';
  END IF;
END$$;

-- Defense in depth: revoke any direct table privileges from anon/authenticated
REVOKE ALL ON TABLE public.subscribers FROM anon, authenticated;

-- Keep service_role policy as-is (already present in your DB):
-- subscribers_service_role_full_access (ALL) USING role='service_role' WITH CHECK role='service_role'


-- 2) Add trigger to encrypt/clear sensitive plaintext fields at write time
--    This ensures even accidental plaintext writes are immediately sanitized.

-- Create a trigger function (security definer, controlled search_path)
CREATE OR REPLACE FUNCTION public.subscribers_encrypt_sensitive_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
BEGIN
  -- Encrypt email if provided in plaintext, then clear plaintext
  IF NEW.email IS NOT NULL AND NEW.user_id IS NOT NULL THEN
    -- Only (re)encrypt if encrypted column is empty or email changed
    IF NEW.email_encrypted IS NULL OR NEW.email <> COALESCE(OLD.email, NEW.email) THEN
      NEW.email_encrypted := public.encrypt_sensitive_data(NEW.email, NEW.user_id);
    END IF;
    NEW.email := NULL; -- clear plaintext
  END IF;

  -- Encrypt Stripe customer id if provided in plaintext, then clear plaintext
  IF NEW.stripe_customer_id IS NOT NULL AND NEW.user_id IS NOT NULL THEN
    IF NEW.stripe_customer_id_encrypted IS NULL OR NEW.stripe_customer_id <> COALESCE(OLD.stripe_customer_id, NEW.stripe_customer_id) THEN
      NEW.stripe_customer_id_encrypted := public.encrypt_sensitive_data(NEW.stripe_customer_id, NEW.user_id);
    END IF;
    NEW.stripe_customer_id := NULL; -- clear plaintext
  END IF;

  RETURN NEW;
END;
$function$;

-- Attach the trigger
DROP TRIGGER IF EXISTS trg_encrypt_subscribers_sensitive ON public.subscribers;
CREATE TRIGGER trg_encrypt_subscribers_sensitive
BEFORE INSERT OR UPDATE ON public.subscribers
FOR EACH ROW
EXECUTE FUNCTION public.subscribers_encrypt_sensitive_columns();


-- 3) Ensure the safe RPCs are callable by authenticated users
-- (They return only minimal, non-sensitive fields and enforce auth inside)
DO $$
BEGIN
  -- Grant EXECUTE on get_my_subscription_status()
  IF EXISTS (
    SELECT 1
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = 'get_my_subscription_status'
  ) THEN
    GRANT EXECUTE ON FUNCTION public.get_my_subscription_status() TO authenticated;
  END IF;

  -- Grant EXECUTE on get_secure_subscription_status()
  IF EXISTS (
    SELECT 1
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = 'get_secure_subscription_status'
  ) THEN
    GRANT EXECUTE ON FUNCTION public.get_secure_subscription_status() TO authenticated;
  END IF;
END$$;

-- Optional extra defense: prevent column-level selection if privileges are later granted.
-- (RLS already prevents table reads, but this is belt-and-braces.)
REVOKE SELECT (email, stripe_customer_id, email_encrypted, stripe_customer_id_encrypted)
ON public.subscribers FROM anon, authenticated;
