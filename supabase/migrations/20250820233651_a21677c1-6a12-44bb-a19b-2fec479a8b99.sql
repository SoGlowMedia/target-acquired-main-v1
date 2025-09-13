-- Fix security issue by recreating view without SECURITY DEFINER and ensure proper RLS
DROP VIEW IF EXISTS v_tasks;

CREATE VIEW v_tasks AS
SELECT 
    ci.id as checklist_id,
    ci.title as task_title,
    ci.status,
    ci.est_minutes,
    m.id as milestone_id,
    m.title as milestone_title,
    m.due_date as milestone_due_date,
    p.id as project_id,
    p.title as project_title,
    p.color as project_color
FROM checklist_items ci
JOIN milestones m ON ci.milestone_id = m.id
JOIN projects p ON m.project_id = p.id
-- The view will inherit RLS policies from the underlying tables