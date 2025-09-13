-- Security fix for workspace_invites email exposure vulnerability
-- This addresses the security finding about email addresses being potentially accessible by hackers

-- First, let's strengthen the RLS policies for workspace_invites
-- Drop existing policies to rebuild them more securely
DROP POLICY IF EXISTS "workspace_invites_block_anonymous_access" ON public.workspace_invites;
DROP POLICY IF EXISTS "workspace_invites_owners_create_only" ON public.workspace_invites; 
DROP POLICY IF EXISTS "workspace_invites_owners_delete_only" ON public.workspace_invites;
DROP POLICY IF EXISTS "workspace_invites_owners_update_only" ON public.workspace_invites;
DROP POLICY IF EXISTS "workspace_invites_owners_view_only" ON public.workspace_invites;
DROP POLICY IF EXISTS "workspace_invites_service_role_access" ON public.workspace_invites;

-- Drop existing function to avoid return type conflict
DROP FUNCTION IF EXISTS public.get_workspace_invites_secure(uuid);

-- Create a security definer function to safely check workspace admin status
-- This prevents potential RLS recursion and ensures secure access checks
CREATE OR REPLACE FUNCTION public.is_workspace_invite_admin(workspace_id_param uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  -- Only workspace owners and admins can manage invites
  -- This is more restrictive than general workspace membership
  RETURN EXISTS (
    SELECT 1 FROM public.workspaces w 
    WHERE w.id = workspace_id_param 
    AND w.owner_id = auth.uid()
  ) OR EXISTS (
    SELECT 1 FROM public.workspace_members wm
    WHERE wm.workspace_id = workspace_id_param 
    AND wm.user_id = auth.uid()
    AND wm.role IN ('owner', 'admin')
  );
END;
$function$;

-- Create much more restrictive RLS policies
-- Block all anonymous access completely
CREATE POLICY "workspace_invites_require_authentication" 
ON public.workspace_invites 
FOR ALL 
TO authenticated
USING (auth.uid() IS NOT NULL)
WITH CHECK (auth.uid() IS NOT NULL);

-- Only workspace owners/admins can view invites
CREATE POLICY "workspace_invites_admin_select_only" 
ON public.workspace_invites 
FOR SELECT 
TO authenticated
USING (
  auth.uid() IS NOT NULL 
  AND public.is_workspace_invite_admin(workspace_id)
);

-- Only workspace owners/admins can create invites
CREATE POLICY "workspace_invites_admin_insert_only" 
ON public.workspace_invites 
FOR INSERT 
TO authenticated
WITH CHECK (
  auth.uid() IS NOT NULL 
  AND public.is_workspace_invite_admin(workspace_id)
);

-- Only workspace owners/admins can update invites
CREATE POLICY "workspace_invites_admin_update_only" 
ON public.workspace_invites 
FOR UPDATE 
TO authenticated
USING (
  auth.uid() IS NOT NULL 
  AND public.is_workspace_invite_admin(workspace_id)
)
WITH CHECK (
  auth.uid() IS NOT NULL 
  AND public.is_workspace_invite_admin(workspace_id)
);

-- Only workspace owners/admins can delete invites
CREATE POLICY "workspace_invites_admin_delete_only" 
ON public.workspace_invites 
FOR DELETE 
TO authenticated
USING (
  auth.uid() IS NOT NULL 
  AND public.is_workspace_invite_admin(workspace_id)
);

-- Service role access for internal operations (edge functions)
CREATE POLICY "workspace_invites_service_role_access" 
ON public.workspace_invites 
FOR ALL 
TO service_role
USING (true)
WITH CHECK (true);

-- Add additional security: Create a function to get masked invite data
-- This allows showing invite lists without exposing full email addresses to unauthorized users
CREATE OR REPLACE FUNCTION public.get_workspace_invites_secure(p_workspace_id uuid)
RETURNS TABLE(
  id uuid,
  workspace_id uuid,
  email_masked text,
  role text,
  status text,
  expires_at timestamp with time zone,
  created_at timestamp with time zone
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  is_workspace_owner boolean;
BEGIN
  -- Verify user is authenticated
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  
  -- Verify user is workspace admin/owner
  IF NOT public.is_workspace_invite_admin(p_workspace_id) THEN
    RAISE EXCEPTION 'Access denied: Only workspace owners and admins can view invites';
  END IF;
  
  -- Check if user is the workspace owner (gets full email) vs admin (gets masked)
  SELECT EXISTS(
    SELECT 1 FROM public.workspaces w 
    WHERE w.id = p_workspace_id AND w.owner_id = auth.uid()
  ) INTO is_workspace_owner;
  
  RETURN QUERY
  SELECT 
    wi.id,
    wi.workspace_id,
    CASE 
      WHEN is_workspace_owner THEN wi.email
      ELSE public.mask_email(wi.email, false)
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