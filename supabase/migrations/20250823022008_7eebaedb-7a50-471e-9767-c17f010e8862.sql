-- Add workspace_type column to workspaces table
ALTER TABLE public.workspaces 
ADD COLUMN workspace_type text NOT NULL DEFAULT 'shared' 
CHECK (workspace_type IN ('personal', 'shared'));

-- Update the create_workspace_with_owner function to support workspace types
CREATE OR REPLACE FUNCTION public.create_workspace_with_owner(p_name text, p_color text DEFAULT NULL::text, p_workspace_type text DEFAULT 'shared'::text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_workspace_id UUID;
  v_user_id UUID;
BEGIN
  v_user_id := auth.uid();
  
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  
  -- Validate workspace_type
  IF p_workspace_type NOT IN ('personal', 'shared') THEN
    RAISE EXCEPTION 'Invalid workspace type. Must be personal or shared';
  END IF;
  
  -- Create workspace
  INSERT INTO public.workspaces (name, color, owner_id, workspace_type)
  VALUES (p_name, p_color, v_user_id, p_workspace_type)
  RETURNING id INTO v_workspace_id;
  
  -- Add owner as member
  INSERT INTO public.workspace_members (workspace_id, user_id, role)
  VALUES (v_workspace_id, v_user_id, 'owner');
  
  RETURN v_workspace_id;
END;
$function$;