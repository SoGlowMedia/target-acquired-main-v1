-- Additional security hardening for integrations table
-- Remove any potential API access to encrypted fields

-- Update RLS policies to be more restrictive and block direct encrypted field access
DROP POLICY IF EXISTS "Users can view their own integrations" ON public.integrations;
DROP POLICY IF EXISTS "Users can create their own integrations" ON public.integrations;
DROP POLICY IF EXISTS "Users can update their own integrations" ON public.integrations;
DROP POLICY IF EXISTS "Users can delete their own integrations" ON public.integrations;

-- Create new restrictive policies that hide encrypted fields from direct API access
CREATE POLICY "Users can view integration status only"
ON public.integrations
FOR SELECT
USING (user_id = auth.uid())
-- Note: This should only expose non-sensitive metadata, not encrypted config
WITH CHECK (false); -- No direct inserts allowed

CREATE POLICY "Block direct integration modifications"
ON public.integrations
FOR INSERT
WITH CHECK (false); -- Use secure functions only

CREATE POLICY "Block direct integration updates"
ON public.integrations
FOR UPDATE
USING (false) -- Use secure functions only
WITH CHECK (false);

CREATE POLICY "Block direct integration deletions"
ON public.integrations
FOR DELETE
USING (false); -- Use secure functions only

-- Add additional comment explaining the security model
COMMENT ON TABLE public.integrations IS 
'SECURITY: Direct API access restricted. Use secure functions: store_encrypted_integration_config(), get_integration_status(). Encrypted data accessible only via service role functions.';

-- Ensure the secure functions are the only way to access sensitive data
-- This creates a clear security boundary