-- Revoke direct SELECT access to v_concept_mastery view for security
-- Users should only access concept mastery data through the secure RPC function
REVOKE SELECT ON public.v_concept_mastery FROM authenticated;
REVOKE SELECT ON public.v_concept_mastery FROM anon;

-- Add comment explaining the security restriction
COMMENT ON VIEW public.v_concept_mastery 
IS 'DEPRECATED: Direct access restricted for security. Use get_concept_mastery_secure() function instead.';