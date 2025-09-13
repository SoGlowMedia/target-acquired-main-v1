-- Add covering indexes for unindexed foreign keys
CREATE INDEX IF NOT EXISTS idx_focus_sessions_milestone_id ON public.focus_sessions(milestone_id);
CREATE INDEX IF NOT EXISTS idx_workspace_invites_used_by ON public.workspace_invites(used_by);

-- Optimize today_focus_minutes function to be more index-friendly
CREATE OR REPLACE FUNCTION public.today_focus_minutes()
 RETURNS integer
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT COALESCE(SUM(duration_minutes), 0)::integer
  FROM focus_sessions
  WHERE user_id = (SELECT auth.uid())
    AND kind = 'work'
    AND started_at >= CURRENT_DATE
    AND started_at < CURRENT_DATE + INTERVAL '1 day'
    AND ended_at IS NOT NULL;
$function$;