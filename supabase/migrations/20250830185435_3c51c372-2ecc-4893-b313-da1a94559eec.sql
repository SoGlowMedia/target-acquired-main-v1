-- Add links field to project_notes table
ALTER TABLE public.project_notes 
ADD COLUMN links text[] DEFAULT '{}'::text[];