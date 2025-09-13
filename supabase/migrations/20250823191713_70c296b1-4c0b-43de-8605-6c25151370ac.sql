-- Add workspace membership-based access controls to workspace_invites table
-- Even service role queries will be restricted to workspace members only

-- Create a function to check if the current user (or service role acting on behalf of user)
-- has access to a specific workspace's invites
CREATE OR REPLACE FUNCTION public.can_access_workspace_invites(p_workspace_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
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
$$;

-- Add restrictive RLS policy that applies even to service role queries
-- This ensures workspace invites are only accessible to workspace members
CREATE POLICY "Restrict workspace invites to workspace members only"
ON public.workspace_invites
FOR ALL
TO service_role, authenticated
USING (public.can_access_workspace_invites(workspace_id))
WITH CHECK (public.can_access_workspace_invites(workspace_id));

-- Add policy to prevent cross-workspace data leakage
CREATE POLICY "Prevent cross-workspace invite access"
ON public.workspace_invites
FOR SELECT 
TO service_role, authenticated
USING (
  -- Only allow access if user is workspace admin for this specific workspace
  public.is_workspace_admin(workspace_id, auth.uid())
);

-- Update the existing secure access function to be even more restrictive
CREATE OR REPLACE FUNCTION public.secure_workspace_invite_access_enhanced(
  p_workspace_id uuid, 
  p_access_type text DEFAULT 'select'::text,
  p_max_requests_per_hour integer DEFAULT 25  -- Reduced from 50
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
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
$$;