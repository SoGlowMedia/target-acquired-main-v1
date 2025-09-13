-- Security Fix: Complete the workspace_invites security update
-- The restrictive policy already exists, now complete the function updates

-- Ensure the restrictive policy exists (recreate if needed)
DROP POLICY IF EXISTS "service_role_controlled_access" ON public.workspace_invites;

CREATE POLICY "service_role_controlled_access" 
ON public.workspace_invites 
FOR ALL 
TO service_role
USING (
  -- Only allow service role access when secure functions explicitly set this flag
  current_setting('app.bypass_rls_for_invites', true) = 'true'
)
WITH CHECK (
  current_setting('app.bypass_rls_for_invites', true) = 'true'
);

-- Update the bypass function (create or replace)
CREATE OR REPLACE FUNCTION public.secure_workspace_invite_access_with_bypass(
  p_workspace_id uuid, 
  p_access_type text DEFAULT 'select'::text, 
  p_max_requests_per_hour integer DEFAULT 25
) 
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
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
  IF p_access_type IN ('insert', 'token_select', 'token_view', 'delete', 'update') AND NOT v_is_admin THEN
    RAISE EXCEPTION 'Access denied: Admin privileges required for this operation';
  END IF;
  
  -- Enhanced rate limiting
  SELECT COUNT(*) INTO v_recent_requests
  FROM public.workspace_invite_access_logs
  WHERE user_id = v_user_id 
    AND workspace_id = p_workspace_id
    AND accessed_at > (NOW() - INTERVAL '1 hour');
  
  IF v_recent_requests >= p_max_requests_per_hour THEN
    RAISE EXCEPTION 'Rate limit exceeded: Too many workspace invite requests in the last hour';
  END IF;
  
  -- Set session variable to allow RLS bypass for this transaction
  PERFORM set_config('app.bypass_rls_for_invites', 'true', true);
  
  -- Log the access attempt
  INSERT INTO public.workspace_invite_access_logs (
    user_id, 
    workspace_id, 
    access_type,
    accessed_at
  ) VALUES (
    v_user_id, 
    p_workspace_id, 
    p_access_type || '_secure_bypass',
    NOW()
  );
  
  RETURN TRUE;
END;
$$;