-- Fix RLS policies for subscribers table to address security scanner concerns
-- Make them more restrictive and properly secure

-- Drop all existing policies first
DROP POLICY IF EXISTS "subscribers_block_public_delete" ON public.subscribers;
DROP POLICY IF EXISTS "subscribers_block_public_insert" ON public.subscribers;
DROP POLICY IF EXISTS "subscribers_block_public_update" ON public.subscribers;
DROP POLICY IF EXISTS "subscribers_no_direct_delete" ON public.subscribers;
DROP POLICY IF EXISTS "subscribers_no_direct_modify" ON public.subscribers;
DROP POLICY IF EXISTS "subscribers_no_direct_update" ON public.subscribers;
DROP POLICY IF EXISTS "subscribers_service_role_access" ON public.subscribers;
DROP POLICY IF EXISTS "subscribers_user_own_data_only" ON public.subscribers;

-- Create comprehensive restrictive policies
-- 1. Block ALL public access by default
CREATE POLICY "subscribers_block_all_public" ON public.subscribers
AS RESTRICTIVE FOR ALL
TO public
USING (false)
WITH CHECK (false);

-- 2. Block all authenticated user access except for limited read access
CREATE POLICY "subscribers_block_authenticated_write" ON public.subscribers
AS RESTRICTIVE FOR INSERT, UPDATE, DELETE
TO authenticated
USING (false)
WITH CHECK (false);

-- 3. Allow service role full access (needed for backend operations)
CREATE POLICY "subscribers_service_role_only" ON public.subscribers
FOR ALL
TO service_role
USING (true)
WITH CHECK (true);

-- 4. Allow users to read ONLY their own basic subscription status (no sensitive data)
CREATE POLICY "subscribers_user_read_own_status" ON public.subscribers
FOR SELECT
TO authenticated
USING (
  user_id = auth.uid() AND
  -- Log this access for audit
  (SELECT public.log_subscriber_access(user_id, 'SELECT'))
);

-- Create logging function for subscriber access
CREATE OR REPLACE FUNCTION public.log_subscriber_access(p_user_id uuid, p_action text)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  -- Log the access attempt
  INSERT INTO public.subscription_audit_log (
    user_id,
    action,
    performed_by,
    performed_at,
    table_name
  ) VALUES (
    p_user_id,
    'RLS_' || p_action,
    auth.uid(),
    NOW(),
    'subscribers'
  );
  
  RETURN true;
END;
$$;

-- Create an admin-only policy for admin operations  
CREATE POLICY "subscribers_admin_access" ON public.subscribers
FOR ALL
TO authenticated
USING (
  -- Only allow admin users access and log it
  (public.is_admin(auth.uid()) OR public.is_owner(auth.uid())) AND
  (SELECT public.log_subscriber_access(user_id, 'ADMIN_ACCESS'))
)
WITH CHECK (
  (public.is_admin(auth.uid()) OR public.is_owner(auth.uid())) AND
  (SELECT public.log_subscriber_access(user_id, 'ADMIN_MODIFY'))
);

-- Ensure all plaintext sensitive columns are cleared permanently
UPDATE public.subscribers 
SET email = NULL, stripe_customer_id = NULL 
WHERE email IS NOT NULL OR stripe_customer_id IS NOT NULL;

-- Add constraint to prevent plaintext data storage
ALTER TABLE public.subscribers 
ADD CONSTRAINT check_no_plaintext_email 
CHECK (email IS NULL OR email = '');

ALTER TABLE public.subscribers 
ADD CONSTRAINT check_no_plaintext_customer_id 
CHECK (stripe_customer_id IS NULL OR stripe_customer_id = '');

-- Create secure view for user access (removes sensitive data exposure)
CREATE OR REPLACE VIEW public.my_subscription_status AS
SELECT 
  user_id,
  subscribed,
  subscription_tier,
  subscription_end,
  is_trial,
  trial_start_date,
  trial_end_date,
  admin_granted_access,
  created_at,
  updated_at
FROM public.subscribers
WHERE user_id = auth.uid();

-- Grant access to the secure view
GRANT SELECT ON public.my_subscription_status TO authenticated;

-- Update the safe subscription status function to use the view
CREATE OR REPLACE FUNCTION public.get_my_safe_subscription_status()
RETURNS TABLE(
  user_id uuid,
  subscribed boolean,
  subscription_tier text,
  subscription_end timestamp with time zone,
  is_trial boolean,
  trial_end_date timestamp with time zone,
  admin_granted_access boolean,
  updated_at timestamp with time zone,
  created_at timestamp with time zone
) LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public AS $$
  SELECT 
    s.user_id,
    s.subscribed,
    s.subscription_tier,
    s.subscription_end,
    s.is_trial,
    s.trial_end_date,
    s.admin_granted_access,
    s.updated_at,
    s.created_at
  FROM public.subscribers s
  WHERE s.user_id = auth.uid();
$$;

-- Fix search path issues for the new functions
CREATE OR REPLACE FUNCTION public.get_decrypted_subscriber_data(p_user_id uuid)
RETURNS TABLE(
  user_id uuid,
  email_address text,
  stripe_customer_id text,
  subscribed boolean,
  subscription_tier text,
  subscription_end timestamp with time zone,
  is_trial boolean,
  trial_start_date timestamp with time zone,
  trial_end_date timestamp with time zone,
  admin_granted_access boolean
) LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  caller_role TEXT;
BEGIN
  caller_role := coalesce(
    current_setting('request.jwt.claims', true)::json->>'role',
    'authenticated'
  );
  
  IF caller_role != 'service_role' THEN
    RAISE EXCEPTION 'Access denied: Service role required for sensitive data decryption';
  END IF;
  
  INSERT INTO public.subscription_audit_log (
    user_id, action, performed_by, performed_at, table_name
  ) VALUES (
    p_user_id, 'DECRYPT_SUBSCRIBER_DATA', auth.uid(), NOW(), 'subscribers'
  );
  
  RETURN QUERY
  SELECT 
    s.user_id,
    CASE WHEN s.email_encrypted IS NOT NULL THEN 
      public.decrypt_sensitive_data(s.email_encrypted, s.user_id)
    ELSE NULL END::text,
    CASE WHEN s.stripe_customer_id_encrypted IS NOT NULL THEN 
      public.decrypt_sensitive_data(s.stripe_customer_id_encrypted, s.user_id)
    ELSE NULL END::text,
    s.subscribed, s.subscription_tier, s.subscription_end,
    s.is_trial, s.trial_start_date, s.trial_end_date, s.admin_granted_access
  FROM public.subscribers s
  WHERE s.user_id = p_user_id;
END;
$$;

-- Update the enforcement function with proper search path
CREATE OR REPLACE FUNCTION public.enforce_subscriber_data_encryption()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  caller_role text;
BEGIN
  caller_role := coalesce(
    current_setting('request.jwt.claims', true)::json->>'role',
    'authenticated'
  );
  
  -- Force clear any sensitive plaintext data
  NEW.email := NULL;
  NEW.stripe_customer_id := NULL;
  
  -- Log the operation
  INSERT INTO public.subscription_audit_log (
    user_id, action, record_id, performed_by, performed_at, table_name
  ) VALUES (
    COALESCE(NEW.user_id, OLD.user_id),
    'ENFORCE_ENCRYPTION_' || TG_OP,
    COALESCE(NEW.id, OLD.id),
    auth.uid(), NOW(), 'subscribers'
  );
  
  RETURN NEW;
END;
$$;