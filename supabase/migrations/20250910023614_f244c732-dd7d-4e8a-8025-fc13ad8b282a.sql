-- Final security hardening: Make service role access more restrictive
-- This addresses the security scanner concern about unrestricted service role access
-- while preserving necessary edge function functionality

-- Drop the overly permissive service role policy
DROP POLICY IF EXISTS "workspace_invites_service_role_bypass" ON public.workspace_invites;

-- Create a more restrictive service role policy that validates the operation context
CREATE POLICY "workspace_invites_service_role_restricted"
ON public.workspace_invites
FOR ALL
TO service_role
USING (
  -- Service role can only access when there's a valid user context
  -- This prevents completely anonymous access while allowing edge functions
  current_setting('request.jwt.claims', true)::json->>'role' = 'service_role'
  AND (
    -- Either there's a valid user ID in the JWT claims
    (current_setting('request.jwt.claims', true)::json->>'sub') IS NOT NULL
    -- Or this is an administrative operation (handled by secure functions)
    OR current_setting('app.bypass_invite_rls', true) = 'true'
  )
)
WITH CHECK (
  current_setting('request.jwt.claims', true)::json->>'role' = 'service_role'
  AND (
    (current_setting('request.jwt.claims', true)::json->>'sub') IS NOT NULL
    OR current_setting('app.bypass_invite_rls', true) = 'true'
  )
);

-- Add additional audit logging for service role access
CREATE OR REPLACE FUNCTION public.audit_workspace_invite_access()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  caller_role text;
  caller_id text;
BEGIN
  caller_role := coalesce(
    current_setting('request.jwt.claims', true)::json->>'role',
    'anonymous'
  );
  
  caller_id := coalesce(
    current_setting('request.jwt.claims', true)::json->>'sub',
    'unknown'
  );
  
  -- Log any service role access for security monitoring
  IF caller_role = 'service_role' THEN
    INSERT INTO public.workspace_invite_access_logs (
      user_id,
      workspace_id, 
      access_type,
      accessed_at
    ) VALUES (
      CASE WHEN caller_id != 'unknown' THEN caller_id::uuid ELSE NULL END,
      COALESCE(NEW.workspace_id, OLD.workspace_id),
      'service_role_' || TG_OP,
      NOW()
    );
  END IF;
  
  RETURN COALESCE(NEW, OLD);
END;
$function$;

-- Add the audit trigger to workspace_invites
DROP TRIGGER IF EXISTS workspace_invites_audit_trigger ON public.workspace_invites;
CREATE TRIGGER workspace_invites_audit_trigger
  AFTER INSERT OR UPDATE OR DELETE
  ON public.workspace_invites
  FOR EACH ROW
  EXECUTE FUNCTION public.audit_workspace_invite_access();