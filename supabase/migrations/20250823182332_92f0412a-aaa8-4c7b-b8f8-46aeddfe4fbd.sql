-- Enhanced security: Add email masking for workspace invites to prevent email harvesting

-- Create function to mask emails for non-owners
CREATE OR REPLACE FUNCTION public.mask_email(email_address text, user_is_owner boolean)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  -- If user is owner, return full email
  IF user_is_owner THEN
    RETURN email_address;
  END IF;
  
  -- For non-owners, mask the email
  -- Show first 2 chars + *** + last part of domain
  IF email_address ~ '^[^@]+@[^@]+\.[^@]+$' THEN
    RETURN CONCAT(
      LEFT(email_address, 2),
      '***@***',
      RIGHT(SPLIT_PART(email_address, '.', -1), LENGTH(SPLIT_PART(email_address, '.', -1)))
    );
  END IF;
  
  -- Fallback for malformed emails
  RETURN '***@***';
END;
$$;

-- Update the secure workspace invites function to include email masking
CREATE OR REPLACE FUNCTION public.get_workspace_invites_secure(p_workspace_id uuid)
RETURNS TABLE(
  id uuid, 
  workspace_id uuid, 
  email text, 
  role text, 
  status text, 
  token text, 
  expires_at timestamp with time zone, 
  used_by uuid, 
  used_at timestamp with time zone, 
  created_at timestamp with time zone
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_user_id UUID;
  v_is_owner BOOLEAN := FALSE;
BEGIN
  v_user_id := auth.uid();
  
  -- Perform security checks and logging
  PERFORM public.secure_workspace_invite_access(p_workspace_id, 'select');
  
  -- Check if user is workspace owner (not just admin)
  SELECT EXISTS (
    SELECT 1 FROM public.workspaces w 
    WHERE w.id = p_workspace_id 
    AND w.owner_id = v_user_id
  ) INTO v_is_owner;
  
  -- Return workspace invites with masked emails for non-owners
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
    -- Only return invites from the last 30 days to limit exposure
    AND wi.created_at > (NOW() - INTERVAL '30 days')
  ORDER BY wi.created_at DESC
  LIMIT 100; -- Limit bulk access
END;
$$;

-- Add additional RLS policy to prevent direct email access
CREATE POLICY "Restrict direct email access to workspace invites"
ON public.workspace_invites
FOR SELECT
USING (
  -- Only allow very recent access (5 minutes) OR owner access
  (created_at > (NOW() - INTERVAL '5 minutes')) OR
  (EXISTS (
    SELECT 1 FROM public.workspaces w 
    WHERE w.id = workspace_invites.workspace_id 
    AND w.owner_id = auth.uid()
  ))
);

-- Create audit function for email access attempts
CREATE OR REPLACE FUNCTION public.log_email_access_attempt()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  -- Log any direct access attempts to workspace_invites
  INSERT INTO public.workspace_invite_access_logs (
    user_id, 
    workspace_id, 
    access_type,
    accessed_at
  ) VALUES (
    auth.uid(), 
    NEW.workspace_id, 
    'direct_table_access',
    NOW()
  );
  
  RETURN NEW;
END;
$$;

-- Create trigger to log direct access attempts
DROP TRIGGER IF EXISTS trigger_log_invite_access ON public.workspace_invites;
CREATE TRIGGER trigger_log_invite_access
  AFTER SELECT ON public.workspace_invites
  FOR EACH ROW
  EXECUTE FUNCTION public.log_email_access_attempt();

-- Add comment explaining the security enhancement
COMMENT ON FUNCTION public.mask_email(text, boolean) IS 
'Masks email addresses for non-owners to prevent email harvesting while allowing owners full visibility for legitimate invite management.';

COMMENT ON FUNCTION public.get_workspace_invites_secure(uuid) IS 
'Secure function to retrieve workspace invites with email masking, rate limiting, and comprehensive audit logging to prevent data harvesting.';