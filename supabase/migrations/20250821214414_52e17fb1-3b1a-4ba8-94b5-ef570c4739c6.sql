-- Add order_index columns to all tables for drag-and-drop functionality

-- Add order_index to projects table
ALTER TABLE public.projects 
ADD COLUMN IF NOT EXISTS order_index INTEGER DEFAULT 0;

-- Add order_index to milestones table
ALTER TABLE public.milestones 
ADD COLUMN IF NOT EXISTS order_index INTEGER DEFAULT 0;

-- Add order_index to checklist_items table  
ALTER TABLE public.checklist_items 
ADD COLUMN IF NOT EXISTS order_index INTEGER DEFAULT 0;

-- Set initial order_index values based on creation order
-- Projects
WITH ordered_projects AS (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY owner_id ORDER BY inserted_at) - 1 as new_order
  FROM public.projects
  WHERE order_index IS NULL OR order_index = 0
)
UPDATE public.projects 
SET order_index = ordered_projects.new_order
FROM ordered_projects
WHERE public.projects.id = ordered_projects.id;

-- Milestones  
WITH ordered_milestones AS (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY project_id ORDER BY id) - 1 as new_order
  FROM public.milestones
  WHERE order_index IS NULL OR order_index = 0
)
UPDATE public.milestones
SET order_index = ordered_milestones.new_order  
FROM ordered_milestones
WHERE public.milestones.id = ordered_milestones.id;

-- Checklist Items
WITH ordered_items AS (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY milestone_id ORDER BY id) - 1 as new_order
  FROM public.checklist_items
  WHERE order_index IS NULL OR order_index = 0
)
UPDATE public.checklist_items
SET order_index = ordered_items.new_order
FROM ordered_items  
WHERE public.checklist_items.id = ordered_items.id;