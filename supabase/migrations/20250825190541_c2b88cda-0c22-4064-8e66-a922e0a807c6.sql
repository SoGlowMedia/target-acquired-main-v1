-- Fix RLS policies for integrations table - correct syntax
-- Remove any potential API access to encrypted fields

-- Update RLS policies to be more restrictive
DROP POLICY IF EXISTS "Users can view integration status only" ON public.integrations;
DROP POLICY IF EXISTS "Block direct integration modifications" ON public.integrations;
DROP POLICY IF EXISTS "Block direct integration updates" ON public.integrations;
DROP POLICY IF EXISTS "Block direct integration deletions" ON public.integrations;

-- Create restrictive policies that block direct API access to sensitive data
CREATE POLICY "Service role only for integrations access"
ON public.integrations
FOR ALL
USING (
  (current_setting('request.jwt.claims', true)::json ->> 'role') = 'service_role'
)
WITH CHECK (
  (current_setting('request.jwt.claims', true)::json ->> 'role') = 'service_role'
);

-- Add additional comment explaining the security model
COMMENT ON TABLE public.integrations IS 
'SECURITY: API access blocked. Only service role functions can access: get_integration_status(), store_encrypted_integration_config(). Encrypted fields protected by service role boundary.';

-- Revoke public access to the table
REVOKE ALL ON public.integrations FROM public;
REVOKE ALL ON public.integrations FROM authenticated;
-- Grant only to service role (implicitly available)

-- This ensures only secure functions can access integration data
-- including the encrypted configuration fields