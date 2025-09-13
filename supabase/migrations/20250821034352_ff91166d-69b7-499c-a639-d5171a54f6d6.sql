-- Drop the problematic v_tasks view completely
DROP VIEW IF EXISTS public.v_tasks;

-- Create a security invoker function instead of a view
-- This will respect RLS policies of the calling user
CREATE OR REPLACE FUNCTION public.get_tasks()
RETURNS TABLE(
    checklist_id uuid,
    task_title text,
    status text,
    est_minutes integer,
    milestone_id uuid,
    milestone_title text,
    milestone_due_date date,
    project_id uuid,
    project_title text,
    project_color text
)
LANGUAGE SQL
SECURITY INVOKER  -- Explicitly use invoker's permissions
STABLE
AS $$
    SELECT 
        ci.id AS checklist_id,
        ci.title AS task_title,
        ci.status,
        ci.est_minutes,
        m.id AS milestone_id,
        m.title AS milestone_title,
        m.due_date AS milestone_due_date,
        p.id AS project_id,
        p.title AS project_title,
        p.color AS project_color
    FROM checklist_items ci
    JOIN milestones m ON ci.milestone_id = m.id
    JOIN projects p ON m.project_id = p.id;
$$;

-- Grant execute permission to authenticated users only
GRANT EXECUTE ON FUNCTION public.get_tasks() TO authenticated;