-- Create a function to properly delete workspaces and all related data
CREATE OR REPLACE FUNCTION public.delete_workspace_cascade(workspace_id_param uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_user_id uuid;
BEGIN
  v_user_id := auth.uid();
  
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  
  -- Check if user can delete this workspace (owner or admin)
  IF NOT is_workspace_admin(workspace_id_param, v_user_id) THEN
    RAISE EXCEPTION 'Not authorized to delete this workspace';
  END IF;
  
  -- Delete all related data in correct order
  -- Delete focus sessions for checklist items in this workspace
  DELETE FROM focus_sessions fs
  WHERE EXISTS (
    SELECT 1 FROM checklist_items ci
    JOIN milestones m ON ci.milestone_id = m.id
    JOIN projects p ON m.project_id = p.id
    WHERE p.workspace_id = workspace_id_param
    AND fs.checklist_item_id = ci.id
  );
  
  -- Delete checklist items
  DELETE FROM checklist_items ci
  WHERE EXISTS (
    SELECT 1 FROM milestones m
    JOIN projects p ON m.project_id = p.id
    WHERE ci.milestone_id = m.id
    AND p.workspace_id = workspace_id_param
  );
  
  -- Delete milestones
  DELETE FROM milestones m
  WHERE EXISTS (
    SELECT 1 FROM projects p
    WHERE m.project_id = p.id
    AND p.workspace_id = workspace_id_param
  );
  
  -- Delete projects
  DELETE FROM projects p
  WHERE p.workspace_id = workspace_id_param;
  
  -- Delete workspace invites
  DELETE FROM workspace_invites wi
  WHERE wi.workspace_id = workspace_id_param;
  
  -- Delete workspace members
  DELETE FROM workspace_members wm
  WHERE wm.workspace_id = workspace_id_param;
  
  -- Delete the workspace itself
  DELETE FROM workspaces w
  WHERE w.id = workspace_id_param;
  
  RETURN true;
END;
$function$;