-- Fix security warnings by setting search_path for functions

-- Update cleanup function with proper search_path
CREATE OR REPLACE FUNCTION public.cleanup_old_invite_logs()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  -- Delete logs older than 90 days
  DELETE FROM public.workspace_invite_access_logs 
  WHERE accessed_at < (NOW() - INTERVAL '90 days');
  
  RETURN NULL;
END;
$$;

-- Update should_cleanup_logs function with proper search_path
CREATE OR REPLACE FUNCTION public.should_cleanup_logs()
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  -- Run cleanup if no cleanup has happened today
  RETURN NOT EXISTS (
    SELECT 1 FROM public.workspace_invite_access_logs 
    WHERE accessed_at > CURRENT_DATE
    AND access_type = 'cleanup'
  );
END;
$$;