-- Security fix: Clear plaintext secrets from integrations table and ensure encrypted storage only

-- Clear any existing plaintext service_config data that may contain secrets
UPDATE public.integrations 
SET service_config = '{}'::jsonb 
WHERE service_config IS NOT NULL 
  AND service_config != '{}'::jsonb;

-- Add a check constraint to prevent future plaintext storage in service_config
-- This ensures service_config can only contain empty objects
ALTER TABLE public.integrations 
ADD CONSTRAINT check_service_config_empty 
CHECK (service_config = '{}'::jsonb);

-- Add comment explaining the security requirement
COMMENT ON COLUMN public.integrations.service_config IS 
'Legacy field - must remain empty for security. Use service_config_encrypted for sensitive data.';

COMMENT ON COLUMN public.integrations.service_config_encrypted IS 
'Encrypted storage for sensitive integration configuration data like API keys and tokens.';