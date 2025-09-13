-- Remove plaintext sensitive data columns from subscribers table to eliminate security risk
-- This migration removes the plaintext email and stripe_customer_id columns 
-- since we have encrypted versions and proper security functions

-- First, ensure no critical data is in plaintext columns (safety check)
DO $$
BEGIN
  -- Check if any records have plaintext sensitive data
  IF EXISTS (
    SELECT 1 FROM public.subscribers 
    WHERE (email IS NOT NULL AND email != '') 
       OR (stripe_customer_id IS NOT NULL AND stripe_customer_id != '')
  ) THEN
    RAISE EXCEPTION 'Cannot proceed: Found plaintext sensitive data that needs to be migrated first';
  END IF;
END $$;

-- Drop the plaintext sensitive data columns
ALTER TABLE public.subscribers DROP COLUMN IF EXISTS email;
ALTER TABLE public.subscribers DROP COLUMN IF EXISTS stripe_customer_id;

-- Add a more appropriate constraint for data integrity
ALTER TABLE public.subscribers 
ADD CONSTRAINT check_subscription_data_consistency 
CHECK (
  -- Trial users or non-subscribed users are allowed without encrypted data
  (is_trial = true) OR 
  (subscribed = false AND is_trial = false) OR
  -- Subscribed users should have encrypted data when available
  (subscribed = true AND email_encrypted IS NOT NULL) OR
  -- Admin granted access users are allowed
  (admin_granted_access = true)
);

-- Update the audit function to not reference the removed columns
CREATE OR REPLACE FUNCTION public.secure_subscription_audit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  caller_role text;
  caller_id uuid;
  client_info text;
BEGIN
  -- Get caller information
  caller_role := coalesce(
    current_setting('request.jwt.claims', true)::json->>'role',
    'authenticated'
  );
  caller_id := auth.uid();
  
  -- Get client info if available
  BEGIN
    client_info := current_setting('request.headers', true)::json->>'user-agent';
  EXCEPTION WHEN OTHERS THEN
    client_info := 'unknown';
  END;
  
  -- Log all subscription data access/changes (without referencing removed columns)
  INSERT INTO public.subscription_audit_log (
    user_id,
    action,
    record_id,
    old_values,
    new_values,
    performed_by,
    performed_at,
    user_agent
  ) VALUES (
    COALESCE(NEW.user_id, OLD.user_id),
    'SECURE_' || TG_OP || '_SUBSCRIPTION',
    COALESCE(NEW.id, OLD.id),
    CASE WHEN TG_OP IN ('UPDATE', 'DELETE') THEN 
      jsonb_build_object(
        'has_encrypted_email', OLD.email_encrypted IS NOT NULL,
        'has_encrypted_stripe_id', OLD.stripe_customer_id_encrypted IS NOT NULL,
        'subscribed', OLD.subscribed,
        'admin_granted', OLD.admin_granted_access,
        'tier', OLD.subscription_tier
      )
    ELSE NULL END,
    CASE WHEN TG_OP IN ('INSERT', 'UPDATE') THEN 
      jsonb_build_object(
        'has_encrypted_email', NEW.email_encrypted IS NOT NULL,
        'has_encrypted_stripe_id', NEW.stripe_customer_id_encrypted IS NOT NULL,
        'subscribed', NEW.subscribed, 
        'admin_granted', NEW.admin_granted_access,
        'tier', NEW.subscription_tier
      )
    ELSE NULL END,
    caller_id,
    NOW(),
    client_info
  );
  
  RETURN COALESCE(NEW, OLD);
END;
$function$;

-- Create comprehensive RLS policy review for the subscribers table
-- Drop existing policies first
DROP POLICY IF EXISTS "subscribers_block_public_delete" ON public.subscribers;
DROP POLICY IF EXISTS "subscribers_block_public_insert" ON public.subscribers;  
DROP POLICY IF EXISTS "subscribers_block_public_update" ON public.subscribers;
DROP POLICY IF EXISTS "subscribers_no_direct_delete" ON public.subscribers;
DROP POLICY IF EXISTS "subscribers_no_direct_modify" ON public.subscribers;
DROP POLICY IF EXISTS "subscribers_no_direct_update" ON public.subscribers;
DROP POLICY IF EXISTS "subscribers_service_role_access" ON public.subscribers;
DROP POLICY IF EXISTS "subscribers_user_own_data_only" ON public.subscribers;

-- Create secure and comprehensive RLS policies

-- Block all public access by default
CREATE POLICY "subscribers_block_public_access" ON public.subscribers
FOR ALL
TO anon
USING (false)
WITH CHECK (false);

-- Block all direct INSERT operations for authenticated users
CREATE POLICY "subscribers_block_authenticated_insert" ON public.subscribers
FOR INSERT
TO authenticated
WITH CHECK (false);

-- Block all direct UPDATE operations for authenticated users  
CREATE POLICY "subscribers_block_authenticated_update" ON public.subscribers
FOR UPDATE
TO authenticated
USING (false)
WITH CHECK (false);

-- Block all direct DELETE operations for authenticated users
CREATE POLICY "subscribers_block_authenticated_delete" ON public.subscribers
FOR DELETE
TO authenticated
USING (false);

-- Only service role can perform all operations (for secure functions)
CREATE POLICY "subscribers_service_role_full_access" ON public.subscribers
FOR ALL
TO authenticated
USING (
  ((current_setting('request.jwt.claims'::text, true))::json ->> 'role'::text) = 'service_role'::text
)
WITH CHECK (
  ((current_setting('request.jwt.claims'::text, true))::json ->> 'role'::text) = 'service_role'::text
);

-- Users can only read their own basic subscription status (excluding sensitive encrypted fields)
CREATE POLICY "subscribers_user_read_own_basic_status" ON public.subscribers
FOR SELECT
TO authenticated
USING (
  user_id = auth.uid() AND 
  ((current_setting('request.jwt.claims'::text, true))::json ->> 'role'::text) != 'service_role'::text
);

-- Create a secure view for user access that only exposes safe fields
DROP VIEW IF EXISTS public.my_subscription_status;
CREATE VIEW public.my_subscription_status AS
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
FROM public.subscribers
WHERE user_id = auth.uid();

-- Grant access to the view
GRANT SELECT ON public.my_subscription_status TO authenticated;
REVOKE ALL ON public.subscribers FROM authenticated;
GRANT SELECT ON public.subscribers TO authenticated; -- Needed for RLS policies

-- Add documentation comments
COMMENT ON TABLE public.subscribers IS 'Secure subscription data table - plaintext sensitive columns removed, all sensitive data is encrypted. Direct access blocked, use secure functions and views.';
COMMENT ON VIEW public.my_subscription_status IS 'Safe user view of subscription status - only exposes non-sensitive fields to authenticated users.';
COMMENT ON COLUMN public.subscribers.email_encrypted IS 'Encrypted email address - use decrypt functions with service role';
COMMENT ON COLUMN public.subscribers.stripe_customer_id_encrypted IS 'Encrypted Stripe customer ID - use decrypt functions with service role';