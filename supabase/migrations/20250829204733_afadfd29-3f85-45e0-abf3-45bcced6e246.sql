-- Create app admin role enum
CREATE TYPE public.app_admin_role AS ENUM ('owner', 'admin', 'privileged_member');

-- Add role column to admin_users table
ALTER TABLE public.admin_users 
ADD COLUMN role public.app_admin_role NOT NULL DEFAULT 'admin';

-- Create is_owner function
CREATE OR REPLACE FUNCTION public.is_owner(user_id_param uuid DEFAULT auth.uid())
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.admin_users 
    WHERE user_id = COALESCE(user_id_param, auth.uid())
    AND role = 'owner'
  );
END;
$function$

-- Create grant_admin function
CREATE OR REPLACE FUNCTION public.grant_admin(p_target_user_id uuid, p_target_email text, p_role public.app_admin_role)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  caller_user_id UUID;
BEGIN
  caller_user_id := auth.uid();
  
  -- Check permissions: Owner can grant any role, Admin can only grant privileged_member
  IF public.is_owner(caller_user_id) THEN
    -- Owner can grant any role
    NULL;
  ELSIF public.is_admin(caller_user_id) AND p_role = 'privileged_member' THEN
    -- Admin can only grant privileged_member
    NULL;
  ELSE
    RAISE EXCEPTION 'Insufficient permissions to grant this role';
  END IF;
  
  -- Insert or update admin user
  INSERT INTO public.admin_users (
    user_id,
    role,
    granted_by
  ) VALUES (
    p_target_user_id,
    p_role,
    caller_user_id
  )
  ON CONFLICT (user_id) DO UPDATE SET
    role = p_role,
    granted_by = caller_user_id,
    granted_at = NOW();
  
  -- Also grant free access if not owner/admin role
  IF p_role = 'privileged_member' THEN
    PERFORM public.admin_grant_free_access(p_target_user_id, p_target_email);
  END IF;
  
  RETURN true;
END;
$function$

-- Create revoke_admin function
CREATE OR REPLACE FUNCTION public.revoke_admin(p_target_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  caller_user_id UUID;
  target_role public.app_admin_role;
BEGIN
  caller_user_id := auth.uid();
  
  -- Get target user's role
  SELECT role INTO target_role 
  FROM public.admin_users 
  WHERE user_id = p_target_user_id;
  
  IF target_role IS NULL THEN
    RAISE EXCEPTION 'User is not an admin';
  END IF;
  
  -- Check permissions: Owner can revoke any role except other owners, Admin can only revoke privileged_member
  IF public.is_owner(caller_user_id) AND target_role != 'owner' THEN
    -- Owner can revoke admin and privileged_member
    NULL;
  ELSIF public.is_admin(caller_user_id) AND target_role = 'privileged_member' THEN
    -- Admin can only revoke privileged_member
    NULL;
  ELSE
    RAISE EXCEPTION 'Insufficient permissions to revoke this role';
  END IF;
  
  -- Remove from admin_users
  DELETE FROM public.admin_users WHERE user_id = p_target_user_id;
  
  -- If was privileged member, also revoke free access
  IF target_role = 'privileged_member' THEN
    UPDATE public.subscribers 
    SET admin_granted_access = false,
        admin_granted_by = NULL,
        admin_granted_at = NULL
    WHERE user_id = p_target_user_id;
  END IF;
  
  RETURN true;
END;
$function$

-- Create admin_revoke_free_access function (for privileged members who keep admin status)
CREATE OR REPLACE FUNCTION public.admin_revoke_free_access(p_target_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  caller_user_id UUID;
BEGIN
  caller_user_id := auth.uid();
  
  -- Check if caller is admin or owner
  IF NOT (public.is_admin(caller_user_id) OR public.is_owner(caller_user_id)) THEN
    RAISE EXCEPTION 'Only administrators can revoke free access';
  END IF;
  
  -- Revoke free access
  UPDATE public.subscribers 
  SET admin_granted_access = false,
      admin_granted_by = NULL,
      admin_granted_at = NULL
  WHERE user_id = p_target_user_id;
  
  RETURN true;
END;
$function$

-- Update RLS policies for admin_users to handle new roles
DROP POLICY IF EXISTS "Admins can view admin users" ON public.admin_users;
CREATE POLICY "Admins and owners can view admin users" 
ON public.admin_users 
FOR SELECT 
USING (public.is_admin() OR public.is_owner());