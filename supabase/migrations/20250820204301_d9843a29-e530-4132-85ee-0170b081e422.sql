-- Create a view for tasks that joins checklist_items, milestones, and projects
CREATE VIEW v_tasks AS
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