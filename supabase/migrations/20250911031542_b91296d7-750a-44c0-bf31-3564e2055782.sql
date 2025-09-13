-- Create secure RPC function for admin revoke access operations
CREATE OR REPLACE FUNCTION public.admin_revoke_free_access_secure(p_target_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  caller_user_id UUID;
BEGIN
  caller_user_id := auth.uid();
  
  -- Verify caller is admin or owner
  IF NOT (public.is_admin(caller_user_id) OR public.is_owner(caller_user_id)) THEN
    RAISE EXCEPTION 'Access denied: Admin or owner privileges required';
  END IF;
  
  -- Set security context for auditing
  PERFORM set_config('app.admin_operation', 'admin_grant_revoke', true);
  PERFORM set_config('app.admin_user_id', caller_user_id::text, true);
  
  -- Revoke admin granted access
  UPDATE public.subscribers 
  SET admin_granted_access = false,
      admin_granted_by = NULL,
      admin_granted_at = NULL,
      updated_at = NOW()
  WHERE user_id = p_target_user_id;
  
  -- Log the security operation
  INSERT INTO public.subscription_audit_log (
    user_id,
    action,
    performed_by,
    performed_at,
    table_name
  ) VALUES (
    p_target_user_id,
    'ADMIN_REVOKE_FREE_ACCESS',
    caller_user_id,
    NOW(),
    'subscribers'
  );
  
  RETURN true;
END;
$function$;