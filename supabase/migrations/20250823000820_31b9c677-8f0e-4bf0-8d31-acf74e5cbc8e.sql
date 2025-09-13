-- Create workspaces table
CREATE TABLE public.workspaces (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  color TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  owner_id UUID NOT NULL
);

-- Create workspace_members table
CREATE TABLE public.workspace_members (
  workspace_id UUID NOT NULL,
  user_id UUID NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner','admin','editor','viewer')),
  joined_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, user_id)
);

-- Create workspace_invites table
CREATE TABLE public.workspace_invites (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  workspace_id UUID NOT NULL,
  email TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin','editor','viewer')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','expired')),
  token TEXT NOT NULL UNIQUE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create notifications table
CREATE TABLE public.notifications (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  title TEXT NOT NULL,
  message TEXT,
  type TEXT NOT NULL DEFAULT 'info',
  read_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Add foreign key constraints
ALTER TABLE public.workspace_members ADD CONSTRAINT workspace_members_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;
ALTER TABLE public.workspace_invites ADD CONSTRAINT workspace_invites_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;

-- Add workspace_id to projects table
ALTER TABLE public.projects ADD COLUMN workspace_id UUID;
ALTER TABLE public.projects ADD CONSTRAINT projects_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE SET NULL;

-- Add assignee_id to checklist_items
ALTER TABLE public.checklist_items ADD COLUMN assignee_id UUID;

-- Create indexes for performance
CREATE INDEX idx_projects_workspace_id ON public.projects(workspace_id);
CREATE INDEX idx_workspace_members_workspace_id ON public.workspace_members(workspace_id);
CREATE INDEX idx_workspace_members_user_id ON public.workspace_members(user_id);
CREATE INDEX idx_workspace_invites_token ON public.workspace_invites(token);
CREATE INDEX idx_notifications_user_id ON public.notifications(user_id);

-- Enable RLS on new tables
ALTER TABLE public.workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspace_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspace_invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- RLS Policies for workspaces
CREATE POLICY "Members can view workspaces" ON public.workspaces
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.workspace_members wm 
      WHERE wm.workspace_id = workspaces.id 
      AND wm.user_id = auth.uid()
    )
  );

CREATE POLICY "Authenticated users can create workspaces" ON public.workspaces
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL AND owner_id = auth.uid());

CREATE POLICY "Owners and admins can update workspaces" ON public.workspaces
  FOR UPDATE USING (
    owner_id = auth.uid() OR
    EXISTS (
      SELECT 1 FROM public.workspace_members wm 
      WHERE wm.workspace_id = workspaces.id 
      AND wm.user_id = auth.uid() 
      AND wm.role IN ('owner','admin')
    )
  );

CREATE POLICY "Owners and admins can delete workspaces" ON public.workspaces
  FOR DELETE USING (
    owner_id = auth.uid() OR
    EXISTS (
      SELECT 1 FROM public.workspace_members wm 
      WHERE wm.workspace_id = workspaces.id 
      AND wm.user_id = auth.uid() 
      AND wm.role IN ('owner','admin')
    )
  );

-- RLS Policies for workspace_members
CREATE POLICY "Members can view workspace members" ON public.workspace_members
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.workspace_members wm2
      WHERE wm2.workspace_id = workspace_members.workspace_id 
      AND wm2.user_id = auth.uid()
    )
  );

CREATE POLICY "Owners and admins can manage members" ON public.workspace_members
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.workspaces w
      WHERE w.id = workspace_members.workspace_id 
      AND (w.owner_id = auth.uid() OR
           EXISTS (
             SELECT 1 FROM public.workspace_members wm 
             WHERE wm.workspace_id = workspace_members.workspace_id 
             AND wm.user_id = auth.uid() 
             AND wm.role IN ('owner','admin')
           ))
    )
  );

-- RLS Policies for workspace_invites
CREATE POLICY "Workspace members can view invites" ON public.workspace_invites
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.workspace_members wm 
      WHERE wm.workspace_id = workspace_invites.workspace_id 
      AND wm.user_id = auth.uid()
    )
  );

CREATE POLICY "Owners and admins can manage invites" ON public.workspace_invites
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.workspaces w
      WHERE w.id = workspace_invites.workspace_id 
      AND (w.owner_id = auth.uid() OR
           EXISTS (
             SELECT 1 FROM public.workspace_members wm 
             WHERE wm.workspace_id = workspace_invites.workspace_id 
             AND wm.user_id = auth.uid() 
             AND wm.role IN ('owner','admin')
           ))
    )
  );

-- RLS Policies for notifications
CREATE POLICY "Users can view their own notifications" ON public.notifications
  FOR SELECT USING (user_id = auth.uid());

CREATE POLICY "Users can update their own notifications" ON public.notifications
  FOR UPDATE USING (user_id = auth.uid());

CREATE POLICY "System can create notifications" ON public.notifications
  FOR INSERT WITH CHECK (true);

-- Update projects RLS policies for shared workspaces
DROP POLICY IF EXISTS "Users can view their own projects" ON public.projects;
DROP POLICY IF EXISTS "Users can create their own projects" ON public.projects;
DROP POLICY IF EXISTS "Users can update their own projects" ON public.projects;
DROP POLICY IF EXISTS "Users can delete their own projects" ON public.projects;

CREATE POLICY "Users can view personal and workspace projects" ON public.projects
  FOR SELECT USING (
    -- Personal projects
    (workspace_id IS NULL AND owner_id = auth.uid()) OR
    -- Workspace projects (any member can view)
    (workspace_id IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.workspace_members wm 
      WHERE wm.workspace_id = projects.workspace_id 
      AND wm.user_id = auth.uid()
    ))
  );

CREATE POLICY "Users can create personal and workspace projects" ON public.projects
  FOR INSERT WITH CHECK (
    -- Personal projects
    (workspace_id IS NULL AND owner_id = auth.uid()) OR
    -- Workspace projects (editors and above can create)
    (workspace_id IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.workspace_members wm 
      WHERE wm.workspace_id = projects.workspace_id 
      AND wm.user_id = auth.uid() 
      AND wm.role IN ('owner','admin','editor')
    ))
  );

CREATE POLICY "Users can update personal and workspace projects" ON public.projects
  FOR UPDATE USING (
    -- Personal projects
    (workspace_id IS NULL AND owner_id = auth.uid()) OR
    -- Workspace projects (editors and above can update)
    (workspace_id IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.workspace_members wm 
      WHERE wm.workspace_id = projects.workspace_id 
      AND wm.user_id = auth.uid() 
      AND wm.role IN ('owner','admin','editor')
    ))
  );

CREATE POLICY "Users can delete personal and workspace projects" ON public.projects
  FOR DELETE USING (
    -- Personal projects
    (workspace_id IS NULL AND owner_id = auth.uid()) OR
    -- Workspace projects (admins and above can delete)
    (workspace_id IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.workspace_members wm 
      WHERE wm.workspace_id = projects.workspace_id 
      AND wm.user_id = auth.uid() 
      AND wm.role IN ('owner','admin')
    ))
  );

-- Update milestones RLS policies for workspace projects
DROP POLICY IF EXISTS "Users can view milestones of their projects" ON public.milestones;
DROP POLICY IF EXISTS "Users can create milestones in their projects" ON public.milestones;
DROP POLICY IF EXISTS "Users can update milestones in their projects" ON public.milestones;
DROP POLICY IF EXISTS "Users can delete milestones in their projects" ON public.milestones;

CREATE POLICY "Users can view milestones in accessible projects" ON public.milestones
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = milestones.project_id AND (
        -- Personal projects
        (p.workspace_id IS NULL AND p.owner_id = auth.uid()) OR
        -- Workspace projects (any member can view)
        (p.workspace_id IS NOT NULL AND EXISTS (
          SELECT 1 FROM public.workspace_members wm 
          WHERE wm.workspace_id = p.workspace_id 
          AND wm.user_id = auth.uid()
        ))
      )
    )
  );

CREATE POLICY "Users can create milestones in editable projects" ON public.milestones
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = milestones.project_id AND (
        -- Personal projects
        (p.workspace_id IS NULL AND p.owner_id = auth.uid()) OR
        -- Workspace projects (editors and above can create)
        (p.workspace_id IS NOT NULL AND EXISTS (
          SELECT 1 FROM public.workspace_members wm 
          WHERE wm.workspace_id = p.workspace_id 
          AND wm.user_id = auth.uid() 
          AND wm.role IN ('owner','admin','editor')
        ))
      )
    )
  );

CREATE POLICY "Users can update milestones in editable projects" ON public.milestones
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = milestones.project_id AND (
        -- Personal projects
        (p.workspace_id IS NULL AND p.owner_id = auth.uid()) OR
        -- Workspace projects (editors and above can update)
        (p.workspace_id IS NOT NULL AND EXISTS (
          SELECT 1 FROM public.workspace_members wm 
          WHERE wm.workspace_id = p.workspace_id 
          AND wm.user_id = auth.uid() 
          AND wm.role IN ('owner','admin','editor')
        ))
      )
    )
  );

CREATE POLICY "Users can delete milestones from deletable projects" ON public.milestones
  FOR DELETE USING (
    EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = milestones.project_id AND (
        -- Personal projects
        (p.workspace_id IS NULL AND p.owner_id = auth.uid()) OR
        -- Workspace projects (admins and above can delete)
        (p.workspace_id IS NOT NULL AND EXISTS (
          SELECT 1 FROM public.workspace_members wm 
          WHERE wm.workspace_id = p.workspace_id 
          AND wm.user_id = auth.uid() 
          AND wm.role IN ('owner','admin')
        ))
      )
    )
  );

-- Update checklist_items RLS policies for workspace projects
DROP POLICY IF EXISTS "Users can view checklist items in their projects" ON public.checklist_items;
DROP POLICY IF EXISTS "Users can create checklist items in their projects" ON public.checklist_items;
DROP POLICY IF EXISTS "Users can update checklist items in their projects" ON public.checklist_items;
DROP POLICY IF EXISTS "Users can delete checklist items in their projects" ON public.checklist_items;

CREATE POLICY "Users can view checklist items in accessible projects" ON public.checklist_items
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.milestones m
      JOIN public.projects p ON p.id = m.project_id
      WHERE m.id = checklist_items.milestone_id AND (
        -- Personal projects
        (p.workspace_id IS NULL AND p.owner_id = auth.uid()) OR
        -- Workspace projects (any member can view)
        (p.workspace_id IS NOT NULL AND EXISTS (
          SELECT 1 FROM public.workspace_members wm 
          WHERE wm.workspace_id = p.workspace_id 
          AND wm.user_id = auth.uid()
        ))
      )
    )
  );

CREATE POLICY "Users can create checklist items in editable projects" ON public.checklist_items
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.milestones m
      JOIN public.projects p ON p.id = m.project_id
      WHERE m.id = checklist_items.milestone_id AND (
        -- Personal projects
        (p.workspace_id IS NULL AND p.owner_id = auth.uid()) OR
        -- Workspace projects (editors and above can create)
        (p.workspace_id IS NOT NULL AND EXISTS (
          SELECT 1 FROM public.workspace_members wm 
          WHERE wm.workspace_id = p.workspace_id 
          AND wm.user_id = auth.uid() 
          AND wm.role IN ('owner','admin','editor')
        ))
      )
    )
  );

CREATE POLICY "Users can update checklist items in editable projects" ON public.checklist_items
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM public.milestones m
      JOIN public.projects p ON p.id = m.project_id
      WHERE m.id = checklist_items.milestone_id AND (
        -- Personal projects
        (p.workspace_id IS NULL AND p.owner_id = auth.uid()) OR
        -- Workspace projects (editors and above can update)
        (p.workspace_id IS NOT NULL AND EXISTS (
          SELECT 1 FROM public.workspace_members wm 
          WHERE wm.workspace_id = p.workspace_id 
          AND wm.user_id = auth.uid() 
          AND wm.role IN ('owner','admin','editor')
        ))
      )
    )
  );

CREATE POLICY "Users can delete checklist items from deletable projects" ON public.checklist_items
  FOR DELETE USING (
    EXISTS (
      SELECT 1 FROM public.milestones m
      JOIN public.projects p ON p.id = m.project_id
      WHERE m.id = checklist_items.milestone_id AND (
        -- Personal projects
        (p.workspace_id IS NULL AND p.owner_id = auth.uid()) OR
        -- Workspace projects (admins and above can delete)
        (p.workspace_id IS NOT NULL AND EXISTS (
          SELECT 1 FROM public.workspace_members wm 
          WHERE wm.workspace_id = p.workspace_id 
          AND wm.user_id = auth.uid() 
          AND wm.role IN ('owner','admin')
        ))
      )
    )
  );

-- Function to create workspace and add owner as member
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
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to validate task assignee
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
$$ LANGUAGE plpgsql;

-- Create trigger for task assignee validation
CREATE TRIGGER validate_checklist_item_assignee
  BEFORE INSERT OR UPDATE ON public.checklist_items
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_task_assignee();