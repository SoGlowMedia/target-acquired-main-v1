-- Fix security warnings by setting search_path for functions

-- Update create_workspace_with_owner function
CREATE OR REPLACE FUNCTION public.create_workspace_with_owner(
  p_name TEXT,
  p_color TEXT DEFAULT NULL
)
RETURNS UUID AS $$
DECLARE
  v_workspace_id UUID;
  v_user_id UUID;
BEGIN
  v_user_id := auth.uid();
  
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  
  -- Create workspace
  INSERT INTO public.workspaces (name, color, owner_id)
  VALUES (p_name, p_color, v_user_id)
  RETURNING id INTO v_workspace_id;
  
  -- Add owner as member
  INSERT INTO public.workspace_members (workspace_id, user_id, role)
  VALUES (v_workspace_id, v_user_id, 'owner');
  
  RETURN v_workspace_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Update validate_task_assignee function
CREATE OR REPLACE FUNCTION public.validate_task_assignee()
RETURNS TRIGGER AS $$
BEGIN
  -- Skip validation if assignee_id is NULL
  IF NEW.assignee_id IS NULL THEN
    RETURN NEW;
  END IF;
  
  -- Check if this is a workspace project
  IF EXISTS (
    SELECT 1 FROM public.milestones m
    JOIN public.projects p ON p.id = m.project_id
    WHERE m.id = NEW.milestone_id AND p.workspace_id IS NOT NULL
  ) THEN
    -- For workspace projects, assignee must be a workspace member
    IF NOT EXISTS (
      SELECT 1 FROM public.milestones m
      JOIN public.projects p ON p.id = m.project_id
      JOIN public.workspace_members wm ON wm.workspace_id = p.workspace_id
      WHERE m.id = NEW.milestone_id AND wm.user_id = NEW.assignee_id
    ) THEN
      RAISE EXCEPTION 'Assignee must be a member of the workspace';
    END IF;
  ELSE
    -- For personal projects, assignee must be the owner
    IF NOT EXISTS (
      SELECT 1 FROM public.milestones m
      JOIN public.projects p ON p.id = m.project_id
      WHERE m.id = NEW.milestone_id AND p.owner_id = NEW.assignee_id
    ) THEN
      RAISE EXCEPTION 'Assignee must be the project owner for personal projects';
    END IF;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;