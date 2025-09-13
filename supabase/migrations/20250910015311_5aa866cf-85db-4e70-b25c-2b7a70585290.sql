-- Fix admin role granting by decoupling subscriber updates from grant_admin function
-- This resolves the issue where grant_admin fails because it tries to modify subscribers table
-- from a user context, which is blocked by the validate_subscription_data trigger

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
  
  -- Insert or update admin user (only handle admin_users table)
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
  
  -- NOTE: Subscriber access is now handled separately by the service role
  -- in the edge function after this RPC call succeeds
  
  RETURN true;
END;
$function$;