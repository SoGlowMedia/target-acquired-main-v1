-- Harden the is_workspace_admin function to prevent user ID spoofing
CREATE OR REPLACE FUNCTION public.is_workspace_admin(workspace_id_param uuid, user_id_param uuid DEFAULT auth.uid())
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  caller_role TEXT;
  effective_user_id UUID;
BEGIN
  -- Check if caller has service role
  caller_role := coalesce(
    current_setting('request.jwt.claims', true)::json->>'role',
    'authenticated'
  );
  
  -- Only service role can override user_id, otherwise use auth.uid()
  IF caller_role = 'service_role' THEN
    effective_user_id := COALESCE(user_id_param, auth.uid());
  ELSE
    effective_user_id := auth.uid();
  END IF;
  
  -- Check if user is owner of the workspace or admin/owner member
  RETURN EXISTS (
    SELECT 1 FROM public.workspaces w 
    WHERE w.id = workspace_id_param 
    AND w.owner_id = effective_user_id
  ) OR EXISTS (
    SELECT 1 FROM public.workspace_members wm
    WHERE wm.workspace_id = workspace_id_param 
    AND wm.user_id = effective_user_id
    AND wm.role IN ('owner', 'admin')
  );
END;
$function$;