-- Security Fix: Restrict workspace invite email access to prevent harvesting
-- This addresses the vulnerability where any workspace member could view invitation emails

-- Drop the overly permissive policy that allows all workspace members to view invites
DROP POLICY IF EXISTS "workspace_invites_members_view_own_workspace_only" ON public.workspace_invites;

-- Create a more restrictive policy: only workspace owners and admins can view invites
CREATE POLICY "workspace_invites_owners_admins_view_only"
ON public.workspace_invites
FOR SELECT
USING (
  (auth.uid() IS NOT NULL) AND 
  is_workspace_invite_admin(workspace_id)
);

-- Add email encryption for existing workspace invites (secure migration)
-- First, add encrypted email column
ALTER TABLE public.workspace_invites 
ADD COLUMN IF NOT EXISTS email_encrypted text;

-- Create a secure function to migrate existing emails to encrypted format
CREATE OR REPLACE FUNCTION public.migrate_workspace_invite_emails_secure()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  invite_record record;
  workspace_owner_id uuid;
BEGIN
  -- Only service role can run this migration
  IF coalesce(
    current_setting('request.jwt.claims', true)::json->>'role',
    'authenticated'
  ) != 'service_role' THEN
    RAISE EXCEPTION 'Access denied: Service role required for email migration';
  END IF;

  -- Encrypt emails for existing invites using workspace owner's context
  FOR invite_record IN 
    SELECT wi.id, wi.email, wi.workspace_id, w.owner_id
    FROM public.workspace_invites wi
    JOIN public.workspaces w ON w.id = wi.workspace_id
    WHERE wi.email_encrypted IS NULL 
    AND wi.email IS NOT NULL 
    AND wi.email != ''
  LOOP
    -- Encrypt email using workspace owner's ID as context
    UPDATE public.workspace_invites
    SET email_encrypted = public.encrypt_sensitive_data(invite_record.email, invite_record.owner_id)
    WHERE id = invite_record.id;
  END LOOP;

  RETURN true;
END;
$function$;

-- Update the create_workspace_invite_secure function to use encrypted emails
CREATE OR REPLACE FUNCTION public.create_workspace_invite_secure(p_workspace_id uuid, p_email text, p_role text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_invite_id UUID;
  v_workspace_owner_id UUID;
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

  -- Get workspace owner for encryption context
  SELECT owner_id INTO v_workspace_owner_id
  FROM public.workspaces
  WHERE id = p_workspace_id;

  IF v_workspace_owner_id IS NULL THEN
    RAISE EXCEPTION 'Workspace not found';
  END IF;
  
  -- Check if invite already exists for this email/workspace (check both encrypted and plaintext)
  IF EXISTS (
    SELECT 1 FROM public.workspace_invites 
    WHERE workspace_id = p_workspace_id 
    AND (
      email = p_email OR 
      (email_encrypted IS NOT NULL AND 
       public.decrypt_sensitive_data(email_encrypted, v_workspace_owner_id) = p_email)
    )
    AND status = 'pending'
    AND expires_at > NOW()
  ) THEN
    RAISE EXCEPTION 'Active invite already exists for this email';
  END IF;
  
  -- Create the invite with encrypted email
  INSERT INTO public.workspace_invites (
    workspace_id,
    email,
    email_encrypted,
    role,
    token,
    expires_at,
    status
  ) VALUES (
    p_workspace_id,
    '', -- Clear plaintext email for new invites
    public.encrypt_sensitive_data(p_email, v_workspace_owner_id),
    p_role,
    encode(gen_random_bytes(32), 'hex'),
    NOW() + INTERVAL '7 days',
    'pending'
  ) RETURNING id INTO v_invite_id;
  
  RETURN v_invite_id;
END;
$function$;

-- Update get_workspace_invites_secure to handle encrypted emails
CREATE OR REPLACE FUNCTION public.get_workspace_invites_secure(p_workspace_id uuid)
RETURNS TABLE(id uuid, workspace_id uuid, email_masked text, role text, status text, expires_at timestamp with time zone, created_at timestamp with time zone)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  is_workspace_owner boolean;
  workspace_owner_id uuid;
BEGIN
  -- Verify user is authenticated
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  
  -- Verify user is workspace admin/owner
  IF NOT public.is_workspace_invite_admin(p_workspace_id) THEN
    RAISE EXCEPTION 'Access denied: Only workspace owners and admins can view invites';
  END IF;

  -- Get workspace owner info
  SELECT w.owner_id INTO workspace_owner_id
  FROM public.workspaces w 
  WHERE w.id = p_workspace_id;

  -- Check if user is the workspace owner (gets full email) vs admin (gets masked)
  SELECT (workspace_owner_id = auth.uid()) INTO is_workspace_owner;
  
  RETURN QUERY
  SELECT 
    wi.id,
    wi.workspace_id,
    CASE 
      WHEN is_workspace_owner THEN 
        COALESCE(
          public.decrypt_sensitive_data(wi.email_encrypted, workspace_owner_id),
          wi.email
        )
      ELSE 
        public.mask_email(
          COALESCE(
            public.decrypt_sensitive_data(wi.email_encrypted, workspace_owner_id),
            wi.email
          ), 
          false
        )
    END as email_masked,
    wi.role,
    wi.status,
    wi.expires_at,
    wi.created_at
  FROM public.workspace_invites wi
  WHERE wi.workspace_id = p_workspace_id
  ORDER BY wi.created_at DESC;
END;
$function$;

-- Add audit logging for workspace invite access
INSERT INTO public.security_audit_log (
  action,
  resource_type,
  user_id,
  created_at
) VALUES (
  'SECURITY_POLICY_UPDATE',
  'workspace_invites_email_protection',
  auth.uid(),
  NOW()
);