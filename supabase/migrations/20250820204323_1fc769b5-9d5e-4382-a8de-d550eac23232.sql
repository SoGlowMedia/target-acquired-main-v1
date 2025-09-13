-- Fix security definer view by recreating with SECURITY INVOKER
DROP VIEW IF EXISTS v_tasks;

CREATE VIEW v_tasks WITH (security_invoker=true) AS
SELECT 
  ci.id as checklist_id,
  ci.title as task_title,
  ci.status,
  ci.est_minutes,
  m.id as milestone_id,
  m.title as milestone_title,
  p.id as project_id,
  p.title as project_title,
  p.color as project_color
FROM checklist_items ci
LEFT JOIN milestones m ON ci.milestone_id = m.id
LEFT JOIN projects p ON m.project_id = p.id;