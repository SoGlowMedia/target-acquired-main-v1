-- Ensure RLS is enabled (no-op if already enabled)
ALTER TABLE public.focus_sessions ENABLE ROW LEVEL SECURITY;

-- Drop existing policies
DROP POLICY IF EXISTS "Users can create their own focus sessions" ON public.focus_sessions;
DROP POLICY IF EXISTS "Users can delete their own focus sessions" ON public.focus_sessions;
DROP POLICY IF EXISTS "Users can update their own focus sessions" ON public.focus_sessions;
DROP POLICY IF EXISTS "Users can view their own focus sessions" ON public.focus_sessions;

-- Recreate policies using the recommended (SELECT auth.uid()) pattern

-- INSERT: users can create their own focus sessions
CREATE POLICY "Users can create their own focus sessions"
  ON public.focus_sessions
  FOR INSERT
  WITH CHECK ((SELECT auth.uid()) = user_id);

-- DELETE: users can delete their own focus sessions
CREATE POLICY "Users can delete their own focus sessions"
  ON public.focus_sessions
  FOR DELETE
  USING ((SELECT auth.uid()) = user_id);

-- UPDATE: users can update their own focus sessions
CREATE POLICY "Users can update their own focus sessions"
  ON public.focus_sessions
  FOR UPDATE
  USING ((SELECT auth.uid()) = user_id);

-- SELECT: users can view their own focus sessions
CREATE POLICY "Users can view their own focus sessions"
  ON public.focus_sessions
  FOR SELECT
  USING (user_id = (SELECT auth.uid()));

-- Add performance indexes for common queries
CREATE INDEX IF NOT EXISTS idx_focus_sessions_user_id ON public.focus_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_focus_sessions_user_started_at ON public.focus_sessions(user_id, started_at);
CREATE INDEX IF NOT EXISTS idx_focus_sessions_user_checklist ON public.focus_sessions(user_id, checklist_item_id);