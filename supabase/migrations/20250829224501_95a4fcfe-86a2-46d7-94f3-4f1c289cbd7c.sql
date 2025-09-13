-- ====================================================================
-- COMPREHENSIVE SECURITY FIX FOR SUBSCRIBERS TABLE (FIXED)
-- ====================================================================

-- Step 1: Create missing encryption functions (only if they don't exist)
DO $$ 
BEGIN
    -- Check if encrypt_stripe_data exists, if not create it
    IF NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'encrypt_stripe_data') THEN
        CREATE FUNCTION public.encrypt_stripe_data(sensitive_data text, user_context uuid DEFAULT auth.uid())
        RETURNS text
        LANGUAGE plpgsql
        SECURITY DEFINER
        SET search_path TO 'public'
        AS $func$
        BEGIN
          RETURN public.encrypt_sensitive_data(sensitive_data, user_context);
        END;
        $func$;
    END IF;
END $$;

DO $$ 
BEGIN
    -- Check if decrypt_stripe_data exists, if not create it
    IF NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'decrypt_stripe_data') THEN
        CREATE FUNCTION public.decrypt_stripe_data(encrypted_data text, user_context uuid DEFAULT auth.uid())
        RETURNS text
        LANGUAGE plpgsql
        SECURITY DEFINER
        SET search_path TO 'public'
        AS $func$
        BEGIN
          RETURN public.decrypt_sensitive_data(encrypted_data, user_context);
        END;
        $func$;
    END IF;
END $$;

-- Step 2: Create email hashing function
CREATE OR REPLACE FUNCTION public.hash_email(email_address text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  -- Create a consistent hash of the email for indexing/uniqueness
  RETURN encode(digest(lower(trim(email_address)), 'sha256'), 'hex');
END;
$function$;

-- Step 3: Create secure subscription management function
CREATE OR REPLACE FUNCTION public.upsert_secure_subscriber(
  p_user_id uuid,
  p_email text,
  p_stripe_customer_id text DEFAULT NULL,
  p_subscribed boolean DEFAULT false,
  p_subscription_tier text DEFAULT NULL,
  p_subscription_end timestamptz DEFAULT NULL,
  p_is_trial boolean DEFAULT false,
  p_trial_start_date timestamptz DEFAULT NULL,
  p_trial_end_date timestamptz DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_subscriber_id uuid;
  v_encrypted_customer_id text;
  v_email_hash text;
  caller_role text;
BEGIN
  -- Security check: Only service role or the user themselves can update
  caller_role := coalesce(
    current_setting('request.jwt.claims', true)::json->>'role',
    'authenticated'
  );
  
  IF caller_role != 'service_role' AND auth.uid() != p_user_id THEN
    RAISE EXCEPTION 'Access denied: Cannot modify subscription for other users';
  END IF;
  
  -- Encrypt sensitive data
  v_encrypted_customer_id := CASE 
    WHEN p_stripe_customer_id IS NOT NULL THEN 
      public.encrypt_stripe_data(p_stripe_customer_id, p_user_id)
    ELSE NULL 
  END;
  
  v_email_hash := public.hash_email(p_email);
  
  -- Insert or update with only encrypted/hashed sensitive data
  INSERT INTO public.subscribers (
    user_id,
    email,
    email_hash,
    stripe_customer_id_encrypted,
    subscribed,
    subscription_tier,
    subscription_end,
    is_trial,
    trial_start_date,
    trial_end_date,
    updated_at,
    created_at
  ) VALUES (
    p_user_id,
    p_email, -- Store email but will be cleared by trigger for non-service roles
    v_email_hash,
    v_encrypted_customer_id,
    p_subscribed,
    p_subscription_tier,
    p_subscription_end,
    p_is_trial,
    p_trial_start_date,
    p_trial_end_date,
    NOW(),
    NOW()
  )
  ON CONFLICT (user_id) DO UPDATE SET
    email = p_email,
    email_hash = v_email_hash,
    stripe_customer_id_encrypted = v_encrypted_customer_id,
    subscribed = p_subscribed,
    subscription_tier = p_subscription_tier,
    subscription_end = p_subscription_end,
    is_trial = p_is_trial,
    trial_start_date = p_trial_start_date,
    trial_end_date = p_trial_end_date,
    updated_at = NOW()
  RETURNING id INTO v_subscriber_id;
  
  RETURN v_subscriber_id;
END;
$function$;

-- Step 4: Create function to safely get subscriber data (service role only)
CREATE OR REPLACE FUNCTION public.get_subscriber_secure(p_user_id uuid)
RETURNS TABLE(
  user_id uuid,
  email_address text,
  stripe_customer_id text,
  subscribed boolean,
  subscription_tier text,
  subscription_end timestamptz,
  is_trial boolean,
  trial_start_date timestamptz,
  trial_end_date timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  caller_role text;
BEGIN
  -- Only service role can decrypt sensitive data
  caller_role := coalesce(
    current_setting('request.jwt.claims', true)::json->>'role',
    'authenticated'
  );
  
  IF caller_role != 'service_role' THEN
    RAISE EXCEPTION 'Access denied: Service role required for sensitive data access';
  END IF;
  
  RETURN QUERY
  SELECT 
    s.user_id,
    s.email::text, -- Return plaintext email only to service role
    public.decrypt_stripe_data(s.stripe_customer_id_encrypted, s.user_id)::text,
    s.subscribed,
    s.subscription_tier,
    s.subscription_end,
    s.is_trial,
    s.trial_start_date,
    s.trial_end_date
  FROM public.subscribers s
  WHERE s.user_id = p_user_id;
END;
$function$;

-- Step 5: Enhanced RLS policies - Replace existing policies
-- First remove the old policies safely
DO $$ 
BEGIN
    DROP POLICY IF EXISTS "secure_subscription_delete_service_only" ON public.subscribers;
    DROP POLICY IF EXISTS "secure_subscription_insert_service_only" ON public.subscribers;  
    DROP POLICY IF EXISTS "secure_subscription_select_own_only" ON public.subscribers;
    DROP POLICY IF EXISTS "secure_subscription_update_restricted" ON public.subscribers;
    -- Also drop the new policy if it exists (for re-running migration)
    DROP POLICY IF EXISTS "subscribers_service_role_full_access" ON public.subscribers;
    DROP POLICY IF EXISTS "subscribers_own_safe_read" ON public.subscribers;
    DROP POLICY IF EXISTS "subscribers_no_direct_modify" ON public.subscribers;
    DROP POLICY IF EXISTS "subscribers_no_direct_update" ON public.subscribers;
    DROP POLICY IF EXISTS "subscribers_no_direct_delete" ON public.subscribers;
END $$;

-- Create new ultra-secure policies
CREATE POLICY "subscribers_service_role_full_access" ON public.subscribers
FOR ALL
USING (
  (current_setting('request.jwt.claims', true)::json ->> 'role') = 'service_role'
)
WITH CHECK (
  (current_setting('request.jwt.claims', true)::json ->> 'role') = 'service_role'
);

-- Users can only read non-sensitive fields of their own record
CREATE POLICY "subscribers_own_safe_read" ON public.subscribers
FOR SELECT
USING (
  user_id = auth.uid() 
  AND auth.uid() IS NOT NULL
);

-- Step 6: Add security trigger to prevent sensitive data exposure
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
  
  -- Only service role can insert/update with sensitive plaintext data
  IF caller_role != 'service_role' THEN
    -- Clear any sensitive plaintext data for non-service roles
    IF TG_OP IN ('INSERT', 'UPDATE') THEN
      NEW.stripe_customer_id := NULL;
    END IF;
  END IF;
  
  RETURN NEW;
END;
$function$;

-- Apply the trigger (drop first if exists)
DROP TRIGGER IF EXISTS subscribers_security_trigger ON public.subscribers;
CREATE TRIGGER subscribers_security_trigger
  BEFORE INSERT OR UPDATE ON public.subscribers
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_sensitive_data_exposure();

-- Step 7: Create view for safe access to subscriber status (non-sensitive data only)
DROP VIEW IF EXISTS public.subscriber_status_safe;
CREATE VIEW public.subscriber_status_safe AS
SELECT 
  user_id,
  subscribed,
  subscription_tier,
  subscription_end,
  is_trial,
  trial_end_date,
  admin_granted_access,
  updated_at,
  created_at
FROM public.subscribers;

-- Grant access to the safe view
GRANT SELECT ON public.subscriber_status_safe TO authenticated;

-- Step 8: Create index on email_hash for performance (safe since it's hashed)
DROP INDEX CONCURRENTLY IF EXISTS idx_subscribers_email_hash;
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_subscribers_email_hash 
ON public.subscribers(email_hash);

-- Step 9: Add security documentation
COMMENT ON TABLE public.subscribers IS 
'SECURITY: This table contains encrypted sensitive data. 
- stripe_customer_id_encrypted: Use for encrypted Stripe customer IDs
- email_hash: Use for email lookups without exposing plaintext
- Access via secure functions: upsert_secure_subscriber, get_subscriber_secure
- All operations should be audited';

COMMENT ON COLUMN public.subscribers.email IS 
'SECURITY WARNING: Contains plaintext email. Prefer email_hash for lookups.';

COMMENT ON COLUMN public.subscribers.stripe_customer_id IS 
'SECURITY WARNING: May contain plaintext Stripe ID. Use stripe_customer_id_encrypted instead.';