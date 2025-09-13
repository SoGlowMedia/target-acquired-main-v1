-- Allow 'study' kind for study-set time logging (used by UI + get_study_time_rollups)
ALTER TABLE public.focus_sessions
  DROP CONSTRAINT IF EXISTS focus_sessions_kind_check;

ALTER TABLE public.focus_sessions
  ADD CONSTRAINT focus_sessions_kind_check
  CHECK (kind IN ('work','break','study'));