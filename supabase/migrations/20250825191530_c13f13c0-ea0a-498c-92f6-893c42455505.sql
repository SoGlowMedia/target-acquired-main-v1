-- Fix workspace_invites RLS to prevent email harvesting
-- Add user-level access controls based on workspace membership

-- Drop the overly broad service role policy
DROP POLICY IF EXISTS "Service role only access for secure functions" ON public.workspace_invites;

-- Create granular policies that check workspace membership
CREATE POLICY "Service role can access for secure functions"
ON public.workspace_invites
FOR ALL
TO service_role
USING (true)
WITH CHECK (true);

-- Allow workspace members to view invites (with proper access control)
CREATE POLICY "Workspace members can view invites"
ON public.workspace_invites
FOR SELECT
TO authenticated
USING (
  -- User must be a member of the workspace to see its invites
  EXISTS (
    SELECT 1 FROM public.workspace_members wm
    WHERE wm.workspace_id = workspace_invites.workspace_id
    AND wm.user_id = auth.uid()
  )
);

-- Only workspace admins can create invites
CREATE POLICY "Workspace admins can create invites"
ON public.workspace_invites
FOR INSERT
TO authenticated
WITH CHECK (
  public.is_workspace_admin(workspace_id, auth.uid())
);

-- Only workspace admins can update invites
CREATE POLICY "Workspace admins can update invites"
ON public.workspace_invites
FOR UPDATE
TO authenticated
USING (
  public.is_workspace_admin(workspace_id, auth.uid())
)
WITH CHECK (
  public.is_workspace_admin(workspace_id, auth.uid())
);

-- Only workspace admins can delete invites
CREATE POLICY "Workspace admins can delete invites"
ON public.workspace_invites
FOR DELETE
TO authenticated
USING (
  public.is_workspace_admin(workspace_id, auth.uid())
);

-- Add security comment
COMMENT ON TABLE public.workspace_invites IS 
'SECURITY: Email addresses protected by workspace membership RLS. Users can only access invites for workspaces they belong to. Secure functions provide additional email masking for non-owners.';