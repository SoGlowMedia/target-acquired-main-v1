-- Add priority levels and enable realtime sync
-- Create priority enum
CREATE TYPE public.priority_level AS ENUM ('low', 'medium', 'high');

-- Add priority column to checklist_items
ALTER TABLE public.checklist_items 
ADD COLUMN priority public.priority_level NOT NULL DEFAULT 'medium';

-- Enable realtime for multi-user sync
ALTER TABLE public.checklist_items REPLICA IDENTITY FULL;
ALTER TABLE public.focus_sessions REPLICA IDENTITY FULL;

-- Add tables to realtime publication
ALTER PUBLICATION supabase_realtime ADD TABLE public.checklist_items;
ALTER PUBLICATION supabase_realtime ADD TABLE public.focus_sessions;