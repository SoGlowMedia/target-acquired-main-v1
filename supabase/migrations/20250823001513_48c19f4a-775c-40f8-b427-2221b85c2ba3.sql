-- Fix infinite recursion in workspace_members RLS policies
-- Create a security definer function to check workspace membership

CREATE OR REPLACE FUNCTION public.is_workspace_member(workspace_id_param UUID, user_id_param UUID DEFAULT auth.uid())
RETURNS BOOLEAN AS $$
BEGIN
  -- This function bypasses RLS to check membership
  RETURN EXISTS (
    SELECT 1 
    FROM public.workspace_members 
    WHERE workspace_id = workspace_id_param 
    AND user_id = COALESCE(user_id_param, auth.uid())
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.is_workspace_admin(workspace_id_param UUID, user_id_param UUID DEFAULT auth.uid())
RETURNS BOOLEAN AS $$
BEGIN
  -- Check if user is owner of the workspace or admin/owner member
  RETURN EXISTS (
    SELECT 1 FROM public.workspaces w 
    WHERE w.id = workspace_id_param 
    AND w.owner_id = COALESCE(user_id_param, auth.uid())
  ) OR EXISTS (
    SELECT 1 FROM public.workspace_members wm
    WHERE wm.workspace_id = workspace_id_param 
    AND wm.user_id = COALESCE(user_id_param, auth.uid())
    AND wm.role IN ('owner', 'admin')
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Drop the problematic policies
DROP POLICY IF EXISTS "Members can view workspace members" ON public.workspace_members;
DROP POLICY IF EXISTS "Owners and admins can manage members" ON public.workspace_members;

-- Create new policies using the security definer functions
CREATE POLICY "Members can view workspace members" ON public.workspace_members
  FOR SELECT USING (
    public.is_workspace_member(workspace_members.workspace_id)
  );

CREATE POLICY "Owners and admins can manage members" ON public.workspace_members
  FOR ALL USING (
    public.is_workspace_admin(workspace_members.workspace_id)
  );

-- Also update workspace policies to use the new functions
DROP POLICY IF EXISTS "Members can view workspaces" ON public.workspaces;
DROP POLICY IF EXISTS "Owners and admins can update workspaces" ON public.workspaces;
DROP POLICY IF EXISTS "Owners and admins can delete workspaces" ON public.workspaces;

CREATE POLICY "Members can view workspaces" ON public.workspaces
  FOR SELECT USING (
    public.is_workspace_member(workspaces.id)
  );

CREATE POLICY "Owners and admins can update workspaces" ON public.workspaces
  FOR UPDATE USING (
    public.is_workspace_admin(workspaces.id)
  );

CREATE POLICY "Owners and admins can delete workspaces" ON public.workspaces
  FOR DELETE USING (
    public.is_workspace_admin(workspaces.id)
  );

-- Update workspace_invites policies too
DROP POLICY IF EXISTS "Workspace members can view invites" ON public.workspace_invites;
DROP POLICY IF EXISTS "Owners and admins can manage invites" ON public.workspace_invites;

CREATE POLICY "Workspace members can view invites" ON public.workspace_invites
  FOR SELECT USING (
    public.is_workspace_member(workspace_invites.workspace_id)
  );

CREATE POLICY "Owners and admins can manage invites" ON public.workspace_invites
  FOR ALL USING (
    public.is_workspace_admin(workspace_invites.workspace_id)
  );