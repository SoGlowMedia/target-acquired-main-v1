-- Security Fix: Restrict workspace_invites access to prevent email harvesting
-- Issue: workspace_invites table is too broadly accessible, exposing email addresses
-- Solution: Restrict access to workspace owners only and add secure access patterns

-- Drop existing overly permissive policies and functions
DROP POLICY IF EXISTS "Workspace members can view invites" ON public.workspace_invites;
DROP POLICY IF EXISTS "Workspace admins can create invites" ON public.workspace_invites;
DROP POLICY IF EXISTS "Workspace admins can update invites" ON public.workspace_invites;
DROP POLICY IF EXISTS "Workspace admins can delete invites" ON public.workspace_invites;
DROP POLICY IF EXISTS "service_role_controlled_access" ON public.workspace_invites;

-- Drop existing functions that might conflict
DROP FUNCTION IF EXISTS public.get_workspace_invites_secure(uuid);
DROP FUNCTION IF EXISTS public.get_workspace_invite_by_token_secure(text);

-- Create secure and restrictive RLS policies

-- Block all anonymous access
CREATE POLICY "workspace_invites_block_anonymous_access" ON public.workspace_invites
FOR ALL
TO anon
USING (false)
WITH CHECK (false);

-- Only workspace owners can view invites (not all members)
CREATE POLICY "workspace_invites_owners_view_only" ON public.workspace_invites
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.workspaces w 
    WHERE w.id = workspace_invites.workspace_id 
    AND w.owner_id = auth.uid()
  )
);

-- Only workspace owners can create invites
CREATE POLICY "workspace_invites_owners_create_only" ON public.workspace_invites
FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.workspaces w 
    WHERE w.id = workspace_invites.workspace_id 
    AND w.owner_id = auth.uid()
  )
);

-- Only workspace owners can update invites
CREATE POLICY "workspace_invites_owners_update_only" ON public.workspace_invites
FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.workspaces w 
    WHERE w.id = workspace_invites.workspace_id 
    AND w.owner_id = auth.uid()
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.workspaces w 
    WHERE w.id = workspace_invites.workspace_id 
    AND w.owner_id = auth.uid()
  )
);

-- Only workspace owners can delete invites
CREATE POLICY "workspace_invites_owners_delete_only" ON public.workspace_invites
FOR DELETE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.workspaces w 
    WHERE w.id = workspace_invites.workspace_id 
    AND w.owner_id = auth.uid()
  )
);

-- Service role access for edge functions (secure operations only)
CREATE POLICY "workspace_invites_service_role_access" ON public.workspace_invites
FOR ALL
TO authenticated
USING (
  ((current_setting('request.jwt.claims'::text, true))::json ->> 'role'::text) = 'service_role'::text
)
WITH CHECK (
  ((current_setting('request.jwt.claims'::text, true))::json ->> 'role'::text) = 'service_role'::text
);

-- Add security constraints
ALTER TABLE public.workspace_invites 
DROP CONSTRAINT IF EXISTS workspace_invites_token_unique;

ALTER TABLE public.workspace_invites 
ADD CONSTRAINT workspace_invites_token_unique UNIQUE (token);

ALTER TABLE public.workspace_invites 
DROP CONSTRAINT IF EXISTS workspace_invites_expires_at_required;

ALTER TABLE public.workspace_invites 
ADD CONSTRAINT workspace_invites_expires_at_required 
CHECK (expires_at IS NOT NULL AND expires_at > created_at);

-- Add index for better performance on secure queries
CREATE INDEX IF NOT EXISTS idx_workspace_invites_workspace_owner 
ON public.workspace_invites (workspace_id, status, expires_at) 
WHERE status = 'pending';

-- Add security documentation
COMMENT ON TABLE public.workspace_invites IS 'Secure workspace invitations table - access restricted to workspace owners only to prevent email harvesting';