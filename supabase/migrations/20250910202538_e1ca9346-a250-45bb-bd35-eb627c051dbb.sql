-- Phase A: Study Time Tracking and Multiple Question Types

-- Add study_set_id to focus_sessions for study time tracking
ALTER TABLE public.focus_sessions 
ADD COLUMN study_set_id UUID REFERENCES public.study_sets(id) ON DELETE SET NULL;

-- Add default project/milestone attribution to study_sets
ALTER TABLE public.study_sets 
ADD COLUMN default_project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
ADD COLUMN default_milestone_id UUID REFERENCES public.milestones(id) ON DELETE SET NULL;

-- Extend study_card_type enum to support multiple question types
ALTER TYPE study_card_type ADD VALUE IF NOT EXISTS 'multiple_choice';
ALTER TYPE study_card_type ADD VALUE IF NOT EXISTS 'typed_answer';

-- Add fields to study_cards for multiple choice and typed answers
ALTER TABLE public.study_cards 
ADD COLUMN options JSONB DEFAULT NULL,
ADD COLUMN acceptable_answers TEXT[] DEFAULT NULL;

-- Add user_answer to study_reviews to track what user actually answered
ALTER TABLE public.study_reviews 
ADD COLUMN user_answer JSONB DEFAULT NULL;

-- Create function to get study time rollups for analytics
CREATE OR REPLACE FUNCTION public.get_study_time_rollups(
  p_user_id UUID DEFAULT auth.uid(),
  p_date_from DATE DEFAULT CURRENT_DATE - INTERVAL '30 days',
  p_date_to DATE DEFAULT CURRENT_DATE
) RETURNS TABLE(
  study_set_id UUID,
  study_set_title TEXT,
  project_id UUID,
  project_title TEXT,
  milestone_id UUID,
  milestone_title TEXT,
  total_minutes INTEGER,
  session_count INTEGER,
  avg_session_minutes NUMERIC,
  last_studied_at TIMESTAMP WITH TIME ZONE
) 
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  -- Security check: users can only see their own data
  IF p_user_id != auth.uid() AND 
     coalesce(current_setting('request.jwt.claims', true)::json->>'role', 'authenticated') != 'service_role' THEN
    RAISE EXCEPTION 'Access denied: Can only view own study time data';
  END IF;

  RETURN QUERY
  SELECT 
    fs.study_set_id,
    ss.title as study_set_title,
    COALESCE(fs.project_id, ss.default_project_id) as project_id,
    p.title as project_title,
    COALESCE(fs.milestone_id, ss.default_milestone_id) as milestone_id,
    m.title as milestone_title,
    COALESCE(SUM(fs.duration_minutes), 0)::INTEGER as total_minutes,
    COUNT(*)::INTEGER as session_count,
    ROUND(AVG(fs.duration_minutes), 2) as avg_session_minutes,
    MAX(fs.ended_at) as last_studied_at
  FROM public.focus_sessions fs
  LEFT JOIN public.study_sets ss ON fs.study_set_id = ss.id
  LEFT JOIN public.projects p ON COALESCE(fs.project_id, ss.default_project_id) = p.id
  LEFT JOIN public.milestones m ON COALESCE(fs.milestone_id, ss.default_milestone_id) = m.id
  WHERE fs.user_id = p_user_id
    AND fs.study_set_id IS NOT NULL
    AND fs.kind = 'study'
    AND fs.started_at::DATE BETWEEN p_date_from AND p_date_to
    AND fs.ended_at IS NOT NULL
  GROUP BY 
    fs.study_set_id, ss.title,
    COALESCE(fs.project_id, ss.default_project_id), p.title,
    COALESCE(fs.milestone_id, ss.default_milestone_id), m.title
  ORDER BY total_minutes DESC;
END;
$function$;

-- Update RLS policies for study time tracking in focus_sessions
-- (The existing policies should already cover study_set_id since they're user-based)

-- Create index for better performance on study time queries
CREATE INDEX IF NOT EXISTS idx_focus_sessions_study_set_kind 
ON public.focus_sessions(user_id, study_set_id, kind, started_at) 
WHERE study_set_id IS NOT NULL;