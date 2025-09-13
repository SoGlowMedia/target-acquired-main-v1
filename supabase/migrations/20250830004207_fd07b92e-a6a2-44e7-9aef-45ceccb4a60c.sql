-- Security Fix: Restrict workspace_invites service role access
-- 
-- ISSUE: The current service role policy allows unrestricted access to sensitive 
-- invitation tokens and emails with 'USING condition: true'. This creates a 
-- security vulnerability where the service role could potentially access all
-- invitation data without proper authorization checks.
--
-- SOLUTION: Replace the overly permissive policy with a restrictive one that
-- only allows service role access in controlled scenarios while preserving
-- the existing secure functions that have proper authorization.

-- Drop the overly permissive service role policy
DROP POLICY IF EXISTS "Service role can access for secure functions" ON public.workspace_invites;

-- Create a more restrictive service role policy that only allows access
-- when specific security conditions are met
CREATE POLICY "service_role_restricted_workspace_invites" 
ON public.workspace_invites 
FOR ALL 
TO service_role
USING (
  -- Only allow service role access when:
  -- 1. The request is for cleanup operations (expired invites)
  -- 2. The request is for system maintenance
  -- 3. Or when called through secure functions that set a session variable
  current_setting('app.bypass_rls_for_invites', true) = 'true'
  OR 
  -- Allow cleanup of expired invites
  (TG_OP = 'DELETE' AND expires_at < NOW() - INTERVAL '1 day')
)
WITH CHECK (
  -- Same conditions for INSERT/UPDATE operations
  current_setting('app.bypass_rls_for_invites', true) = 'true'
);

-- Update the secure functions to set the bypass flag when needed
-- This ensures only authorized function calls can bypass RLS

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
  
  -- Log the access attempt with additional context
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

-- Update existing secure functions to use the new bypass mechanism
CREATE OR REPLACE FUNCTION public.get_workspace_invites_secure(p_workspace_id uuid)
RETURNS TABLE(id uuid, workspace_id uuid, email text, role text, status text, token text, expires_at timestamp with time zone, used_by uuid, used_at timestamp with time zone, created_at timestamp with time zone)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID;
  v_is_owner BOOLEAN := FALSE;
  v_is_admin BOOLEAN := FALSE;
BEGIN
  v_user_id := auth.uid();
  
  -- Enhanced security: Perform strict admin/owner verification with bypass
  PERFORM public.secure_workspace_invite_access_with_bypass(p_workspace_id, 'select');
  
  -- Check if user is workspace owner
  SELECT EXISTS (
    SELECT 1 FROM public.workspaces w 
    WHERE w.id = p_workspace_id 
    AND w.owner_id = v_user_id
  ) INTO v_is_owner;
  
  -- Check if user is workspace admin
  SELECT public.is_workspace_admin(p_workspace_id, v_user_id) INTO v_is_admin;
  
  -- Additional security: Only allow owners and admins
  IF NOT v_is_admin THEN
    RAISE EXCEPTION 'Access denied: Only workspace owners and admins can view invites';
  END IF;
  
  -- Return workspace invites with appropriate email masking
  RETURN QUERY
  SELECT 
    wi.id,
    wi.workspace_id,
    public.mask_email(wi.email, v_is_owner) as email,
    wi.role,
    wi.status,
    CASE 
      WHEN v_is_owner THEN wi.token 
      ELSE '***masked***' 
    END as token,
    wi.expires_at,
    wi.used_by,
    wi.used_at,
    wi.created_at
  FROM public.workspace_invites wi
  WHERE wi.workspace_id = p_workspace_id
    AND wi.created_at > (NOW() - INTERVAL '30 days')
    AND (wi.status IN ('pending', 'accepted') OR wi.used_at > (NOW() - INTERVAL '7 days'))
  ORDER BY wi.created_at DESC
  LIMIT 50;
END;
$$;

CREATE OR REPLACE FUNCTION public.create_workspace_invite_secure(p_workspace_id uuid, p_email text, p_role text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_invite_id UUID;
BEGIN
  -- Perform security checks and set bypass flag
  PERFORM public.secure_workspace_invite_access_with_bypass(p_workspace_id, 'insert');
  
  -- Validate email format
  IF NOT p_email ~ '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$' THEN
    RAISE EXCEPTION 'Invalid email format';
  END IF;
  
  -- Validate role
  IF p_role NOT IN ('viewer', 'editor', 'admin') THEN
    RAISE EXCEPTION 'Invalid role. Must be viewer, editor, or admin';
  END IF;
  
  -- Check if invite already exists for this email/workspace
  IF EXISTS (
    SELECT 1 FROM public.workspace_invites 
    WHERE workspace_id = p_workspace_id 
    AND email = p_email 
    AND status = 'pending'
    AND expires_at > NOW()
  ) THEN
    RAISE EXCEPTION 'Active invite already exists for this email';
  END IF;
  
  -- Create the invite
  INSERT INTO public.workspace_invites (
    workspace_id,
    email,
    role,
    token,
    expires_at,
    status
  ) VALUES (
    p_workspace_id,
    p_email,
    p_role,
    encode(gen_random_bytes(32), 'hex'),
    NOW() + INTERVAL '7 days',
    'pending'
  ) RETURNING id INTO v_invite_id;
  
  RETURN v_invite_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_workspace_invite_token_secure(p_workspace_id uuid, p_invite_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid;
  v_token text;
  v_is_owner boolean;
BEGIN
  v_user_id := auth.uid();

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  -- Enforce rate-limited, audited access with bypass
  PERFORM public.secure_workspace_invite_access_with_bypass(p_workspace_id, 'token_select');

  -- Strict: Only workspace owner can fetch raw invite token
  SELECT EXISTS(
    SELECT 1
    FROM public.workspaces w
    WHERE w.id = p_workspace_id
      AND w.owner_id = v_user_id
  ) INTO v_is_owner;

  IF NOT v_is_owner THEN
    RAISE EXCEPTION 'Access denied: Only workspace owners can retrieve invite tokens';
  END IF;

  -- Return token only for pending and non-expired invites
  SELECT wi.token
    INTO v_token
  FROM public.workspace_invites wi
  WHERE wi.id = p_invite_id
    AND wi.workspace_id = p_workspace_id
    AND wi.status = 'pending'
    AND (wi.expires_at IS NULL OR wi.expires_at > NOW())
  LIMIT 1;

  IF v_token IS NULL THEN
    RAISE EXCEPTION 'Invite not found or not eligible';
  END IF;

  -- Audit this token view
  INSERT INTO public.workspace_invite_access_logs (user_id, workspace_id, access_type, accessed_at)
  VALUES (v_user_id, p_workspace_id, 'secure_token_view', NOW());

  RETURN v_token;
END;
$$;

-- Add a cleanup function that service role can use for maintenance
CREATE OR REPLACE FUNCTION public.cleanup_expired_workspace_invites()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  deleted_count INTEGER;
  caller_role TEXT;
BEGIN
  -- Check if caller has service role
  caller_role := coalesce(
    current_setting('request.jwt.claims', true)::json->>'role',
    'authenticated'
  );
  
  IF caller_role != 'service_role' THEN
    RAISE EXCEPTION 'Access denied: service role required for cleanup operations';
  END IF;
  
  -- Set bypass flag for cleanup operation
  PERFORM set_config('app.bypass_rls_for_invites', 'true', true);
  
  -- Delete expired invites (more than 1 day past expiration)
  DELETE FROM public.workspace_invites 
  WHERE expires_at < (NOW() - INTERVAL '1 day')
  AND status = 'pending';
  
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  
  -- Log the cleanup operation
  INSERT INTO public.workspace_invite_access_logs (
    user_id, 
    workspace_id, 
    access_type,
    accessed_at
  ) VALUES (
    '00000000-0000-0000-0000-000000000000'::uuid, -- System UUID
    '00000000-0000-0000-0000-000000000000'::uuid, -- System operation
    'system_cleanup_expired_invites',
    NOW()
  );
  
  RETURN deleted_count;
END;
$$;