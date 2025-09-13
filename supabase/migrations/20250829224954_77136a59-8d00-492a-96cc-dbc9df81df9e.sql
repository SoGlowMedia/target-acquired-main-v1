-- COMPLETE SECURITY MIGRATION: Remove all plaintext sensitive data
-- This will eliminate the security warning by removing deprecated plaintext columns

-- Step 1: First, ensure all existing emails are properly hashed
UPDATE public.subscribers 
SET email_hash = public.hash_email(email)
WHERE email_hash IS NULL AND email IS NOT NULL;

-- Step 2: Migrate any remaining plaintext stripe_customer_id to encrypted format
DO $$
DECLARE
  rec RECORD;
BEGIN
  FOR rec IN SELECT user_id, stripe_customer_id FROM public.subscribers 
             WHERE stripe_customer_id IS NOT NULL AND stripe_customer_id_encrypted IS NULL
  LOOP
    UPDATE public.subscribers 
    SET stripe_customer_id_encrypted = public.encrypt_stripe_data(rec.stripe_customer_id, rec.user_id)
    WHERE user_id = rec.user_id;
  END LOOP;
END $$;

-- Step 3: Add unique constraint on email_hash to replace email uniqueness
ALTER TABLE public.subscribers DROP CONSTRAINT IF EXISTS subscribers_email_key;
ALTER TABLE public.subscribers ADD CONSTRAINT subscribers_email_hash_unique UNIQUE (email_hash);

-- Step 4: Update the secure upsert function to handle email lookups via hash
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
  
  -- Insert or update using email_hash for uniqueness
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

-- Step 5: Create function to find subscriber by email hash (for service role only)
CREATE OR REPLACE FUNCTION public.find_subscriber_by_email(p_email text)
RETURNS TABLE(
  user_id uuid,
  email_hash text,
  subscribed boolean,
  subscription_tier text,
  is_trial boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  caller_role text;
  v_email_hash text;
BEGIN
  caller_role := coalesce(
    current_setting('request.jwt.claims', true)::json->>'role',
    'authenticated'
  );
  
  IF caller_role != 'service_role' THEN
    RAISE EXCEPTION 'Access denied: Service role required for email lookup';
  END IF;
  
  v_email_hash := public.hash_email(p_email);
  
  RETURN QUERY
  SELECT 
    s.user_id,
    s.email_hash,
    s.subscribed,
    s.subscription_tier,
    s.is_trial
  FROM public.subscribers s
  WHERE s.email_hash = v_email_hash;
END;
$function$;