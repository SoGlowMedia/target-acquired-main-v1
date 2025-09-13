-- Projects table
CREATE TABLE IF NOT EXISTS public.projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  color TEXT,
  start_date DATE,
  due_date DATE,
  inserted_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Milestones table
CREATE TABLE IF NOT EXISTS public.milestones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  start_date DATE,
  due_date DATE,
  order_index INT DEFAULT 0
);

-- Checklist items (tasks) table
CREATE TABLE IF NOT EXISTS public.checklist_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  milestone_id UUID NOT NULL REFERENCES public.milestones(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  status TEXT CHECK (status IN ('todo','doing','done')) DEFAULT 'todo',
  est_minutes INT,
  completed_at TIMESTAMPTZ,
  order_index INT DEFAULT 0
);

-- Focus sessions (timer logs) table
CREATE TABLE IF NOT EXISTS public.focus_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  milestone_id UUID REFERENCES public.milestones(id) ON DELETE SET NULL,
  checklist_item_id UUID REFERENCES public.checklist_items(id) ON DELETE SET NULL,
  kind TEXT NOT NULL CHECK (kind IN ('work','break')),
  started_at TIMESTAMPTZ NOT NULL,
  ended_at TIMESTAMPTZ,
  duration_minutes INT,
  source TEXT
);

-- Enable RLS
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.milestones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.checklist_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.focus_sessions ENABLE ROW LEVEL SECURITY;

-- RLS Policies for projects
CREATE POLICY "Users can view their own projects" ON public.projects
  FOR SELECT USING (auth.uid() = owner_id);

CREATE POLICY "Users can create their own projects" ON public.projects
  FOR INSERT WITH CHECK (auth.uid() = owner_id);

CREATE POLICY "Users can update their own projects" ON public.projects
  FOR UPDATE USING (auth.uid() = owner_id);

CREATE POLICY "Users can delete their own projects" ON public.projects
  FOR DELETE USING (auth.uid() = owner_id);

-- RLS Policies for milestones
CREATE POLICY "Users can view milestones of their projects" ON public.milestones
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.projects 
      WHERE projects.id = milestones.project_id 
      AND projects.owner_id = auth.uid()
    )
  );

CREATE POLICY "Users can create milestones in their projects" ON public.milestones
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.projects 
      WHERE projects.id = milestones.project_id 
      AND projects.owner_id = auth.uid()
    )
  );

CREATE POLICY "Users can update milestones in their projects" ON public.milestones
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM public.projects 
      WHERE projects.id = milestones.project_id 
      AND projects.owner_id = auth.uid()
    )
  );

CREATE POLICY "Users can delete milestones in their projects" ON public.milestones
  FOR DELETE USING (
    EXISTS (
      SELECT 1 FROM public.projects 
      WHERE projects.id = milestones.project_id 
      AND projects.owner_id = auth.uid()
    )
  );

-- RLS Policies for checklist_items
CREATE POLICY "Users can view checklist items in their projects" ON public.checklist_items
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.milestones 
      JOIN public.projects ON projects.id = milestones.project_id
      WHERE milestones.id = checklist_items.milestone_id 
      AND projects.owner_id = auth.uid()
    )
  );

CREATE POLICY "Users can create checklist items in their projects" ON public.checklist_items
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.milestones 
      JOIN public.projects ON projects.id = milestones.project_id
      WHERE milestones.id = checklist_items.milestone_id 
      AND projects.owner_id = auth.uid()
    )
  );

CREATE POLICY "Users can update checklist items in their projects" ON public.checklist_items
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM public.milestones 
      JOIN public.projects ON projects.id = milestones.project_id
      WHERE milestones.id = checklist_items.milestone_id 
      AND projects.owner_id = auth.uid()
    )
  );

CREATE POLICY "Users can delete checklist items in their projects" ON public.checklist_items
  FOR DELETE USING (
    EXISTS (
      SELECT 1 FROM public.milestones 
      JOIN public.projects ON projects.id = milestones.project_id
      WHERE milestones.id = checklist_items.milestone_id 
      AND projects.owner_id = auth.uid()
    )
  );

-- RLS Policies for focus_sessions
CREATE POLICY "Users can view their own focus sessions" ON public.focus_sessions
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own focus sessions" ON public.focus_sessions
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own focus sessions" ON public.focus_sessions
  FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own focus sessions" ON public.focus_sessions
  FOR DELETE USING (auth.uid() = user_id);

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger for projects updated_at
CREATE TRIGGER update_projects_updated_at
  BEFORE UPDATE ON public.projects
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Indexes for better performance
CREATE INDEX IF NOT EXISTS projects_owner_id_idx ON public.projects(owner_id);
CREATE INDEX IF NOT EXISTS milestones_project_id_idx ON public.milestones(project_id);
CREATE INDEX IF NOT EXISTS checklist_items_milestone_id_idx ON public.checklist_items(milestone_id);
CREATE INDEX IF NOT EXISTS focus_sessions_user_id_idx ON public.focus_sessions(user_id);
CREATE INDEX IF NOT EXISTS focus_sessions_project_id_idx ON public.focus_sessions(project_id);
CREATE INDEX IF NOT EXISTS focus_sessions_started_at_idx ON public.focus_sessions(started_at);