-- Fix security definer view issue
-- Drop the existing v_tasks view that likely has SECURITY DEFINER
DROP VIEW IF EXISTS public.v_tasks;

-- Recreate the view without SECURITY DEFINER (uses invoker's permissions)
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

-- Ensure RLS is enabled on the view (though it inherits from underlying tables)
ALTER VIEW public.v_tasks SET (security_invoker = true);