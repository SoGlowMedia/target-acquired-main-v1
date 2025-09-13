-- Enable realtime for focus_sessions table
ALTER TABLE public.focus_sessions REPLICA IDENTITY FULL;

-- Add focus_sessions to realtime publication
ALTER PUBLICATION supabase_realtime ADD TABLE public.focus_sessions;