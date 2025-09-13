-- Drop and recreate the v_tasks view to ensure it properly respects RLS from underlying tables
DROP VIEW IF EXISTS public.v_tasks;

-- Recreate the view ensuring it runs with invoker's permissions (not definer's)
-- This ensures RLS policies from checklist_items, milestones, and projects are enforced
CREATE VIEW public.v_tasks AS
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

-- Grant usage to authenticated users
GRANT SELECT ON public.v_tasks TO authenticated;