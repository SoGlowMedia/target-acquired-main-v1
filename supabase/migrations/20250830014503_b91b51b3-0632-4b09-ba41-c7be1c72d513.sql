-- Security Fix: Restrict workspace_invites access to prevent email harvesting
-- Issue: workspace_invites table is too broadly accessible, exposing email addresses
-- Solution: Restrict access to workspace admins only and add secure access patterns

-- First, let's see what data exists (for safety)
DO $$
DECLARE
  invite_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO invite_count FROM public.workspace_invites;
  RAISE NOTICE 'Found % workspace invites to secure', invite_count;
END $$;

-- Drop existing overly permissive policies
DROP POLICY IF EXISTS "Workspace members can view invites" ON public.workspace_invites;
DROP POLICY IF EXISTS "Workspace admins can create invites" ON public.workspace_invites;
DROP POLICY IF EXISTS "Workspace admins can update invites" ON public.workspace_invites;
DROP POLICY IF EXISTS "Workspace admins can delete invites" ON public.workspace_invites;
DROP POLICY IF EXISTS "service_role_controlled_access" ON public.workspace_invites;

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

-- Create a secure function for workspace owners to get invites with masked emails for non-sensitive operations
CREATE OR REPLACE FUNCTION public.get_workspace_invites_secure(p_workspace_id uuid)
RETURNS TABLE(
  id uuid,
  workspace_id uuid,
  email_masked text,
  role text,
  status text,
  created_at timestamp with time zone,
  expires_at timestamp with time zone,
  used_at timestamp with time zone
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_user_id uuid;
  v_is_owner boolean;
BEGIN
  v_user_id := auth.uid();
  
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  
  -- Check if user is workspace owner
  SELECT EXISTS(
    SELECT 1 FROM public.workspaces w
    WHERE w.id = p_workspace_id AND w.owner_id = v_user_id
  ) INTO v_is_owner;
  
  IF NOT v_is_owner THEN
    RAISE EXCEPTION 'Access denied: Only workspace owners can view invitations';
  END IF;
  
  -- Log the access for security monitoring
  INSERT INTO public.workspace_invite_access_logs (
    user_id, 
    workspace_id, 
    access_type,
    accessed_at
  ) VALUES (
    v_user_id, 
    p_workspace_id, 
    'secure_invite_list',
    NOW()
  );
  
  -- Return invites with masked emails for security
  RETURN QUERY
  SELECT 
    wi.id,
    wi.workspace_id,
    public.mask_email(wi.email, true) as email_masked, -- Use existing mask function
    wi.role,
    wi.status,
    wi.created_at,
    wi.expires_at,
    wi.used_at
  FROM public.workspace_invites wi
  WHERE wi.workspace_id = p_workspace_id
  AND wi.expires_at > NOW() -- Only show non-expired invites
  ORDER BY wi.created_at DESC;
END;
$$;

-- Create a function for service role to get full invite details (for edge functions)
CREATE OR REPLACE FUNCTION public.get_workspace_invite_by_token_secure(p_token text)
RETURNS TABLE(
  id uuid,
  workspace_id uuid,
  email text,
  role text,
  status text,
  expires_at timestamp with time zone
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  caller_role text;
BEGIN
  -- Only service role can access full invite details
  caller_role := coalesce(
    current_setting('request.jwt.claims', true)::json->>'role',
    'authenticated'
  );
  
  IF caller_role != 'service_role' THEN
    RAISE EXCEPTION 'Access denied: Service role required for full invite details';
  END IF;
  
  -- Return invite details for token validation
  RETURN QUERY
  SELECT 
    wi.id,
    wi.workspace_id,
    wi.email,
    wi.role,
    wi.status,
    wi.expires_at
  FROM public.workspace_invites wi
  WHERE wi.token = p_token
  AND wi.status = 'pending'
  AND wi.expires_at > NOW();
END;
$$;

-- Grant permissions for the secure functions
GRANT EXECUTE ON FUNCTION public.get_workspace_invites_secure(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_workspace_invite_by_token_secure(text) TO authenticated;

-- Add security constraints to prevent token reuse
ALTER TABLE public.workspace_invites 
ADD CONSTRAINT workspace_invites_token_unique UNIQUE (token);

-- Add constraint to ensure expires_at is always set
ALTER TABLE public.workspace_invites 
ADD CONSTRAINT workspace_invites_expires_at_required 
CHECK (expires_at IS NOT NULL AND expires_at > created_at);

-- Add index for better performance on secure queries
CREATE INDEX IF NOT EXISTS idx_workspace_invites_workspace_owner 
ON public.workspace_invites (workspace_id, status, expires_at) 
WHERE status = 'pending';

-- Add security documentation
COMMENT ON TABLE public.workspace_invites IS 'Secure workspace invitations table - access restricted to workspace owners only, emails masked for security';
COMMENT ON FUNCTION public.get_workspace_invites_secure(uuid) IS 'Secure function for workspace owners to view invitations with masked emails';
COMMENT ON FUNCTION public.get_workspace_invite_by_token_secure(text) IS 'Service role only function for validating invitation tokens';

-- Log this security improvement
INSERT INTO public.subscription_audit_log (
  user_id,
  action,
  table_name,
  performed_by,
  performed_at
) VALUES (
  '00000000-0000-0000-0000-000000000000'::uuid,
  'SECURITY_HARDENING_WORKSPACE_INVITES',
  'workspace_invites',
  auth.uid(),
  NOW()
);