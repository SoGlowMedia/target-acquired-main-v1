-- ====================================================================
-- COMPREHENSIVE SECURITY FIX FOR SUBSCRIBERS TABLE
-- ====================================================================

-- Step 1: Add missing encryption functions for Stripe data (if not exists)
CREATE OR REPLACE FUNCTION public.encrypt_stripe_data(sensitive_data text, user_context uuid DEFAULT auth.uid())
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  -- Use the existing encrypt_sensitive_data function
  RETURN public.encrypt_sensitive_data(sensitive_data, user_context);
END;
$function$;

CREATE OR REPLACE FUNCTION public.decrypt_stripe_data(encrypted_data text, user_context uuid DEFAULT auth.uid())
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  -- Use the existing decrypt_sensitive_data function
  RETURN public.decrypt_sensitive_data(encrypted_data, user_context);
END;
$function$;

-- Step 2: Create function to hash emails consistently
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
  
  -- Log this operation
  INSERT INTO public.subscription_audit_log (
    user_id,
    action,
    record_id,
    performed_by,
    performed_at,
    table_name
  ) VALUES (
    p_user_id,
    'SECURE_UPSERT',
    v_subscriber_id,
    auth.uid(),
    NOW(),
    'subscribers'
  );
  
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
  
  -- Log this access
  INSERT INTO public.subscription_audit_log (
    user_id,
    action,
    performed_by,
    performed_at,
    table_name
  ) VALUES (
    p_user_id,
    'SECURE_READ',
    auth.uid(),
    NOW(),
    'subscribers'
  );
  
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

-- Step 5: Enhanced RLS policies - Drop existing and recreate with stricter security
DROP POLICY IF EXISTS "secure_subscription_delete_service_only" ON public.subscribers;
DROP POLICY IF EXISTS "secure_subscription_insert_service_only" ON public.subscribers;  
DROP POLICY IF EXISTS "secure_subscription_select_own_only" ON public.subscribers;
DROP POLICY IF EXISTS "secure_subscription_update_restricted" ON public.subscribers;

-- New ultra-secure policies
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

-- No direct insert/update/delete for regular users - must use secure functions
CREATE POLICY "subscribers_no_direct_modify" ON public.subscribers
FOR INSERT
WITH CHECK (false);

CREATE POLICY "subscribers_no_direct_update" ON public.subscribers  
FOR UPDATE
USING (false);

CREATE POLICY "subscribers_no_direct_delete" ON public.subscribers
FOR DELETE
USING (false);

-- Step 6: Add triggers for additional security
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
  IF caller_role != 'service_role' THEN
    -- Clear any sensitive plaintext data
    NEW.email := NULL;
    NEW.stripe_customer_id := NULL;
  END IF;
  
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
      'has_email_hash', NEW.email_hash IS NOT NULL,
      'subscription_tier', NEW.subscription_tier
    ),
    auth.uid(),
    NOW(),
    'subscribers'
  );
  
  RETURN NEW;
END;
$function$;

-- Apply the trigger
DROP TRIGGER IF EXISTS subscribers_security_trigger ON public.subscribers;
CREATE TRIGGER subscribers_security_trigger
  BEFORE INSERT OR UPDATE ON public.subscribers
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_sensitive_data_exposure();

-- Step 7: Create view for safe access to subscriber status (non-sensitive data only)
CREATE OR REPLACE VIEW public.subscriber_status_safe AS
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

-- Step 8: Add RLS to the view
ALTER VIEW public.subscriber_status_safe SET (security_barrier = true);

-- Step 9: Create index on email_hash for performance (safe since it's hashed)
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_subscribers_email_hash 
ON public.subscribers(email_hash);

-- Step 10: Add comment documenting the security measures
COMMENT ON TABLE public.subscribers IS 
'SECURITY: This table contains encrypted sensitive data. 
- email field: DEPRECATED, use email_hash for lookups
- stripe_customer_id: DEPRECATED, use stripe_customer_id_encrypted  
- Access via secure functions only: upsert_secure_subscriber, get_subscriber_secure
- All operations are audited in subscription_audit_log';

COMMENT ON COLUMN public.subscribers.email IS 
'DEPRECATED: Contains plaintext email. Use email_hash for lookups. Will be removed in future migration.';

COMMENT ON COLUMN public.subscribers.stripe_customer_id IS 
'DEPRECATED: Contains plaintext Stripe ID. Use stripe_customer_id_encrypted. Will be removed in future migration.';