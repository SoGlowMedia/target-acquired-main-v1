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
$function$;

-- Create admin_revoke_free_access function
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
$function$;