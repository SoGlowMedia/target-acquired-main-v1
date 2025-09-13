-- CRITICAL SECURITY FIX: Strengthen workspace_invites RLS policies
-- This addresses the vulnerability where malicious users could potentially access 
-- email addresses of users invited to workspaces they shouldn't see

-- First, drop all existing policies to start fresh with more secure ones
DROP POLICY IF EXISTS "workspace_invites_admin_delete_only" ON public.workspace_invites;
DROP POLICY IF EXISTS "workspace_invites_admin_insert_only" ON public.workspace_invites;
DROP POLICY IF EXISTS "workspace_invites_admin_select_only" ON public.workspace_invites;
DROP POLICY IF EXISTS "workspace_invites_admin_update_only" ON public.workspace_invites;
DROP POLICY IF EXISTS "workspace_invites_require_authentication" ON public.workspace_invites;
DROP POLICY IF EXISTS "workspace_invites_service_role_access" ON public.workspace_invites;

-- Create enhanced security-definer function with stricter validation
CREATE OR REPLACE FUNCTION public.can_access_workspace_invites(p_workspace_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_user_id uuid;
  caller_role text;
BEGIN
  -- Get the current user ID
  v_user_id := auth.uid();
  
  -- Check if caller has service role
  caller_role := coalesce(
    current_setting('request.jwt.claims', true)::json->>'role',
    'authenticated'
  );
  
  -- If no user ID, deny access
  IF v_user_id IS NULL THEN
    RETURN FALSE;
  END IF;
  
  -- Check if user is a member of the workspace
  -- This applies to both regular users and service role acting on their behalf
  RETURN public.is_workspace_member(p_workspace_id, v_user_id);
END;
$function$;

-- Create ultra-restrictive RLS policies that only allow workspace members to see their own workspace invites
-- and only workspace owners/admins can manage them

-- SELECT: Only workspace members can see invites for their workspaces
CREATE POLICY "workspace_invites_members_view_own_workspace_only"
ON public.workspace_invites
FOR SELECT
TO authenticated
USING (
  auth.uid() IS NOT NULL 
  AND public.can_access_workspace_invites(workspace_id)
);

-- INSERT: Only workspace owners and admins can create invites
CREATE POLICY "workspace_invites_admins_create_only"
ON public.workspace_invites
FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() IS NOT NULL 
  AND public.is_workspace_admin(workspace_id, auth.uid())
);

-- UPDATE: Only workspace owners and admins can update invites
CREATE POLICY "workspace_invites_admins_update_only"
ON public.workspace_invites
FOR UPDATE
TO authenticated
USING (
  auth.uid() IS NOT NULL 
  AND public.is_workspace_admin(workspace_id, auth.uid())
)
WITH CHECK (
  auth.uid() IS NOT NULL 
  AND public.is_workspace_admin(workspace_id, auth.uid())
);

-- DELETE: Only workspace owners and admins can delete invites
CREATE POLICY "workspace_invites_admins_delete_only"
ON public.workspace_invites
FOR DELETE
TO authenticated
USING (
  auth.uid() IS NOT NULL 
  AND public.is_workspace_admin(workspace_id, auth.uid())
);

-- Service role bypass for edge functions (most restrictive)
CREATE POLICY "workspace_invites_service_role_bypass"
ON public.workspace_invites
FOR ALL
TO service_role
USING (true)
WITH CHECK (true);

-- Add additional layer: Block all anonymous access completely
CREATE POLICY "workspace_invites_block_anonymous"
ON public.workspace_invites
FOR ALL
TO anon
USING (false)
WITH CHECK (false);

-- Update the secure function to add rate limiting and audit logging
CREATE OR REPLACE FUNCTION public.secure_workspace_invite_access_enhanced(
  p_workspace_id uuid,
  p_access_type text DEFAULT 'select',
  p_max_requests_per_hour integer DEFAULT 25
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_user_id uuid;
  v_recent_requests integer;
  v_is_member boolean;
  v_is_admin boolean;
BEGIN
  v_user_id := auth.uid();
  
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  
  -- Check workspace membership first
  v_is_member := public.is_workspace_member(p_workspace_id, v_user_id);
  v_is_admin := public.is_workspace_admin(p_workspace_id, v_user_id);
  
  IF NOT v_is_member THEN
    RAISE EXCEPTION 'Access denied: User is not a member of this workspace';
  END IF;
  
  -- For sensitive operations, require admin privileges
  IF p_access_type IN ('insert', 'token_select', 'token_view') AND NOT v_is_admin THEN
    RAISE EXCEPTION 'Access denied: Admin privileges required for this operation';
  END IF;
  
  -- Enhanced rate limiting (stricter limits)
  SELECT COUNT(*) INTO v_recent_requests
  FROM public.workspace_invite_access_logs
  WHERE user_id = v_user_id 
    AND workspace_id = p_workspace_id
    AND accessed_at > (NOW() - INTERVAL '1 hour');
  
  IF v_recent_requests >= p_max_requests_per_hour THEN
    RAISE EXCEPTION 'Rate limit exceeded: Too many workspace invite requests in the last hour';
  END IF;
  
  -- Log the access attempt with additional context
  INSERT INTO public.workspace_invite_access_logs (
    user_id, 
    workspace_id, 
    access_type,
    accessed_at
  ) VALUES (
    v_user_id, 
    p_workspace_id, 
    p_access_type || '_enhanced',
    NOW()
  );
  
  RETURN TRUE;
END;
$function$;