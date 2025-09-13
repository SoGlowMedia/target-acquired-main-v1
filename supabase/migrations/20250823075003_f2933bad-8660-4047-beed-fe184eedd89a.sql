-- Replace the permissive SELECT policy with a restrictive one for workspace_invites
DROP POLICY IF EXISTS "Admins can view invites" ON public.workspace_invites;

-- Create new policy that only allows admins/owners to view invites
CREATE POLICY "Only admins can view invites"
ON public.workspace_invites
FOR SELECT
USING (is_workspace_admin(workspace_id));