-- Enable RLS on the v_tasks view
ALTER VIEW public.v_tasks ENABLE ROW LEVEL SECURITY;

-- Add RLS policy to ensure users can only see tasks from their own projects
CREATE POLICY "Users can view tasks from their own projects" 
ON public.v_tasks 
FOR SELECT 
USING (
  EXISTS (
    SELECT 1 
    FROM projects p 
    WHERE p.id = v_tasks.project_id 
    AND p.owner_id = auth.uid()
  )
);