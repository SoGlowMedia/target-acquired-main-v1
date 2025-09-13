-- Complete the security fix by updating all secure workspace invite functions

-- Update get_workspace_invites_secure to use the bypass mechanism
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
  
  -- Enhanced security: Perform strict verification and set bypass flag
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

-- Update create_workspace_invite_secure to use the bypass mechanism  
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

-- Update get_workspace_invite_token_secure to use the bypass mechanism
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

  RETURN v_token;
END;
$$;