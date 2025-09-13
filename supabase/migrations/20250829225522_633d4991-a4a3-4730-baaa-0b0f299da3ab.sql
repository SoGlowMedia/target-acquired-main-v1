
-- 1) Create enum for feedback status (safe if already exists)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'feedback_status') THEN
    CREATE TYPE public.feedback_status AS ENUM ('open', 'in_review', 'resolved');
  END IF;
END $$;

-- 2) Create feedback table
CREATE TABLE IF NOT EXISTS public.feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  message text NOT NULL,
  category text,
  page_url text,
  user_agent text,
  status public.feedback_status NOT NULL DEFAULT 'open',
  admin_response text,
  responded_by uuid,
  responded_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.feedback IS 'User feedback submissions. Users can create and view their own. Admins/Owners can view/manage all.';

-- 3) Enable RLS
ALTER TABLE public.feedback ENABLE ROW LEVEL SECURITY;

-- 4) RLS Policies
-- Users can create their own feedback
CREATE POLICY "Users can create their own feedback"
  ON public.feedback
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

-- Users can view their own feedback
CREATE POLICY "Users can view their own feedback"
  ON public.feedback
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- Admins and owners can view all feedback
CREATE POLICY "Admins and owners can view feedback"
  ON public.feedback
  FOR SELECT
  TO authenticated
  USING (public.is_admin() OR public.is_owner());

-- Admins and owners can update feedback (e.g., status/response)
CREATE POLICY "Admins and owners can update feedback"
  ON public.feedback
  FOR UPDATE
  TO authenticated
  USING (public.is_admin() OR public.is_owner())
  WITH CHECK (public.is_admin() OR public.is_owner());

-- Admins and owners can delete feedback
CREATE POLICY "Admins and owners can delete feedback"
  ON public.feedback
  FOR DELETE
  TO authenticated
  USING (public.is_admin() OR public.is_owner());

-- 5) Update timestamp trigger
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'set_feedback_updated_at') THEN
    CREATE TRIGGER set_feedback_updated_at
    BEFORE UPDATE ON public.feedback
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();
  END IF;
END $$;

-- 6) Helpful indexes
CREATE INDEX IF NOT EXISTS feedback_created_at_idx ON public.feedback (created_at DESC);
CREATE INDEX IF NOT EXISTS feedback_status_idx ON public.feedback (status);
