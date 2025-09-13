-- Add start_date and due_date columns to checklist_items table
ALTER TABLE public.checklist_items 
ADD COLUMN start_date date,
ADD COLUMN due_date date;