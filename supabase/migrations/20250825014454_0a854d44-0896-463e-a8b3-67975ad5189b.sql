-- Fix conflicting RLS policies on workspace_invites table to prevent email harvesting
-- Drop all existing conflicting policies
DROP POLICY IF EXISTS "Admins can create invites through secure functions" ON public.workspace_invites;
DROP POLICY IF EXISTS "Admins can delete invites through secure functions" ON public.workspace_invites;
DROP POLICY IF EXISTS "Allow invite usage updates through secure functions" ON public.workspace_invites;
DROP POLICY IF EXISTS "Block direct email access - use secure functions only" ON public.workspace_invites;
DROP POLICY IF EXISTS "No direct access - use secure functions only" ON public.workspace_invites;
DROP POLICY IF EXISTS "Prevent cross-workspace invite access" ON public.workspace_invites;
DROP POLICY IF EXISTS "Restrict workspace invites to workspace members only" ON public.workspace_invites;

-- Create a single, secure policy structure
-- Only service_role can access the table directly (for secure functions)
CREATE POLICY "Service role only access for secure functions"
ON public.workspace_invites
FOR ALL
USING (
  (current_setting('request.jwt.claims', true)::json ->> 'role') = 'service_role'
)
WITH CHECK (
  (current_setting('request.jwt.claims', true)::json ->> 'role') = 'service_role'
);

-- Add additional security: Log access attempts for monitoring
CREATE OR REPLACE FUNCTION public.log_workspace_invite_access()
RETURNS TRIGGER AS $$
BEGIN
  -- Log direct table access attempts (should only be service_role)
  IF (current_setting('request.jwt.claims', true)::json ->> 'role') != 'service_role' THEN
    -- This should never happen with proper RLS, but log it for security monitoring
    INSERT INTO public.workspace_invite_access_logs (
      user_id, 
      workspace_id, 
      access_type,
      accessed_at
    ) VALUES (
      auth.uid(), 
      COALESCE(NEW.workspace_id, OLD.workspace_id), 
      'unauthorized_direct_access_attempt',
      NOW()
    );
  END IF;
  
  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create trigger to monitor access
DROP TRIGGER IF EXISTS log_workspace_invite_access_trigger ON public.workspace_invites;
CREATE TRIGGER log_workspace_invite_access_trigger
  AFTER INSERT OR UPDATE OR DELETE ON public.workspace_invites
  FOR EACH ROW EXECUTE FUNCTION public.log_workspace_invite_access();