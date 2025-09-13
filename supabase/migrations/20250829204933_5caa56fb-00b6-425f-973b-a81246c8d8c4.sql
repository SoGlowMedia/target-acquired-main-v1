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
CREATE OR REPLACE FUNCTION public.grant_admin(p_target_user_id uuid, p_target_email text, p_role text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  caller_user_id UUID;
  role_enum public.app_admin_role;
BEGIN
  caller_user_id := auth.uid();
  
  -- Convert text to enum
  role_enum := p_role::public.app_admin_role;
  
  -- Check permissions: Owner can grant any role, Admin can only grant privileged_member
  IF public.is_owner(caller_user_id) THEN
    -- Owner can grant any role
    NULL;
  ELSIF public.is_admin(caller_user_id) AND role_enum = 'privileged_member' THEN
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
    role_enum,
    caller_user_id
  )
  ON CONFLICT (user_id) DO UPDATE SET
    role = role_enum,
    granted_by = caller_user_id,
    granted_at = NOW();
  
  -- Also grant free access if privileged_member role
  IF role_enum = 'privileged_member' THEN
    PERFORM public.admin_grant_free_access(p_target_user_id, p_target_email);
  END IF;
  
  RETURN true;
END;
$function$