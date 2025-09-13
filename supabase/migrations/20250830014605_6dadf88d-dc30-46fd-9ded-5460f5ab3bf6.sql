-- Create secure functions for workspace invites management
-- These functions provide controlled access to workspace invite data

-- Function for workspace owners to get invites with masked emails for security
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
    public.mask_email(wi.email, true) as email_masked,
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

-- Function for service role to get full invite details (for edge functions)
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

-- Grant appropriate permissions
GRANT EXECUTE ON FUNCTION public.get_workspace_invites_secure(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_workspace_invite_by_token_secure(text) TO authenticated;

-- Add documentation for the functions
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
  'SECURITY_HARDENING_WORKSPACE_INVITES_COMPLETE',
  'workspace_invites',
  auth.uid(),
  NOW()
);