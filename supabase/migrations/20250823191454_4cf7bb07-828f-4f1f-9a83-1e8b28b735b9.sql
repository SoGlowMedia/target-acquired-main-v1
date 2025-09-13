-- Create a secure function to fetch a single invite token with strict owner-only access
-- and audited, rate-limited access via secure_workspace_invite_access.
-- This removes the need for any service-role SELECTs from edge functions.

CREATE OR REPLACE FUNCTION public.get_workspace_invite_token_secure(
  p_workspace_id uuid,
  p_invite_id uuid
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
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

  -- Enforce rate-limited, audited access
  PERFORM public.secure_workspace_invite_access(p_workspace_id, 'token_select');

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

  -- Return token only for pending and non-expired invites scoped to the workspace
  SELECT wi.token
    INTO v_token
  FROM public.workspace_invites wi
  WHERE wi.id = p_invite_id
    AND wi.workspace_id = p_workspace_id
    AND wi.status = 'pending'
    AND (wi.expires_at IS NULL OR wi.expires_at > NOW())
  LIMIT 1;

  IF v_token IS NULL THEN
    RAISE EXCEPTION 'Invite not found or not eligible (wrong workspace, not pending, or expired)';
  END IF;

  -- Audit this token view
  INSERT INTO public.workspace_invite_access_logs (user_id, workspace_id, access_type, accessed_at)
  VALUES (v_user_id, p_workspace_id, 'token_view', NOW());

  RETURN v_token;
END;
$$;