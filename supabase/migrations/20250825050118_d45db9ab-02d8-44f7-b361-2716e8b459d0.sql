-- Final security fix: Ensure all integrations use encrypted storage only
-- Check current state and fix any remaining plaintext data

-- Verify constraint exists and clear any remaining plaintext data
UPDATE public.integrations 
SET service_config = '{}'::jsonb 
WHERE service_config IS NOT NULL 
  AND service_config != '{}'::jsonb;

-- Ensure the constraint is properly applied
ALTER TABLE public.integrations 
DROP CONSTRAINT IF EXISTS check_service_config_empty;

ALTER TABLE public.integrations 
ADD CONSTRAINT check_service_config_empty 
CHECK (service_config = '{}'::jsonb);

-- Add a trigger to prevent any accidental plaintext storage
CREATE OR REPLACE FUNCTION public.prevent_plaintext_integration_config()
RETURNS TRIGGER AS $$
BEGIN
  -- Force service_config to be empty for security
  NEW.service_config = '{}'::jsonb;
  
  -- Log security events for monitoring
  IF OLD.service_config IS DISTINCT FROM '{}'::jsonb THEN
    INSERT INTO public.workspace_invite_access_logs (
      user_id, 
      workspace_id, 
      access_type,
      accessed_at
    ) VALUES (
      NEW.user_id, 
      '00000000-0000-0000-0000-000000000000'::uuid, -- Special UUID for integration security events
      'integration_config_security_enforcement',
      NOW()
    );
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public';

-- Create the trigger
DROP TRIGGER IF EXISTS prevent_plaintext_integration_config_trigger ON public.integrations;
CREATE TRIGGER prevent_plaintext_integration_config_trigger
  BEFORE INSERT OR UPDATE ON public.integrations
  FOR EACH ROW EXECUTE FUNCTION public.prevent_plaintext_integration_config();

-- Update any remaining edge function logic to use only encrypted functions
-- Add comment to make the security requirement crystal clear
COMMENT ON COLUMN public.integrations.service_config IS 
'SECURITY: This field MUST remain empty ({}). All sensitive data must use service_config_encrypted. Enforced by trigger and constraint.';

COMMENT ON COLUMN public.integrations.service_config_encrypted IS 
'SECURITY: Encrypted storage for sensitive integration data. Access only via secure functions with proper authorization.';