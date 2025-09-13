-- Create todo_lists table
CREATE TABLE public.todo_lists (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  color TEXT,
  project_id UUID,
  milestone_id UUID,
  order_index INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create todos table
CREATE TABLE public.todos (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  todo_list_id UUID NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  completed BOOLEAN NOT NULL DEFAULT false,
  completed_at TIMESTAMP WITH TIME ZONE,
  priority TEXT NOT NULL DEFAULT 'medium',
  due_date DATE,
  project_id UUID,
  milestone_id UUID,
  checklist_item_id UUID,
  order_index INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Add foreign key constraints
ALTER TABLE public.todos
ADD CONSTRAINT todos_todo_list_id_fkey
FOREIGN KEY (todo_list_id) REFERENCES public.todo_lists(id) ON DELETE CASCADE;

-- Enable Row Level Security
ALTER TABLE public.todo_lists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.todos ENABLE ROW LEVEL SECURITY;

-- Create RLS policies for todo_lists
CREATE POLICY "Users can view their own todo lists"
ON public.todo_lists FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own todo lists"
ON public.todo_lists FOR INSERT
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own todo lists"
ON public.todo_lists FOR UPDATE
USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own todo lists"
ON public.todo_lists FOR DELETE
USING (auth.uid() = user_id);

-- Create RLS policies for todos
CREATE POLICY "Users can view todos in their own lists"
ON public.todos FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.todo_lists tl
    WHERE tl.id = todos.todo_list_id AND tl.user_id = auth.uid()
  )
);

CREATE POLICY "Users can create todos in their own lists"
ON public.todos FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.todo_lists tl
    WHERE tl.id = todos.todo_list_id AND tl.user_id = auth.uid()
  )
);

CREATE POLICY "Users can update todos in their own lists"
ON public.todos FOR UPDATE
USING (
  EXISTS (
    SELECT 1 FROM public.todo_lists tl
    WHERE tl.id = todos.todo_list_id AND tl.user_id = auth.uid()
  )
);

CREATE POLICY "Users can delete todos in their own lists"
ON public.todos FOR DELETE
USING (
  EXISTS (
    SELECT 1 FROM public.todo_lists tl
    WHERE tl.id = todos.todo_list_id AND tl.user_id = auth.uid()
  )
);

-- Create updated_at triggers
CREATE TRIGGER update_todo_lists_updated_at
  BEFORE UPDATE ON public.todo_lists
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER update_todos_updated_at
  BEFORE UPDATE ON public.todos
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Create indexes for better performance
CREATE INDEX idx_todo_lists_user_id ON public.todo_lists(user_id);
CREATE INDEX idx_todo_lists_project_id ON public.todo_lists(project_id);
CREATE INDEX idx_todos_todo_list_id ON public.todos(todo_list_id);
CREATE INDEX idx_todos_project_id ON public.todos(project_id);
CREATE INDEX idx_todos_milestone_id ON public.todos(milestone_id);
CREATE INDEX idx_todos_checklist_item_id ON public.todos(checklist_item_id);