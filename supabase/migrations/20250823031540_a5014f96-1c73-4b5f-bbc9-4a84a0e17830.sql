
-- 1) Ensure profiles.user_id is unique so it can be referenced by a FK
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_indexes
    WHERE schemaname = 'public'
      AND indexname = 'profiles_user_id_key'
  ) AND NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'profiles_user_id_key'
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_user_id_key UNIQUE (user_id);
  END IF;
END$$;

-- 2) Recreate the FK from workspace_members.user_id -> profiles.user_id
DO $$
BEGIN
  -- Drop if it exists (points to the wrong target or stale)
  IF EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'workspace_members_user_id_fkey'
  ) THEN
    ALTER TABLE public.workspace_members
      DROP CONSTRAINT workspace_members_user_id_fkey;
  END IF;

  -- Create with the exact name the code expects
  ALTER TABLE public.workspace_members
    ADD CONSTRAINT workspace_members_user_id_fkey
    FOREIGN KEY (user_id)
    REFERENCES public.profiles(user_id)
    ON DELETE CASCADE;
END$$;

-- 3) Helper function: are_workspace_comembers(user_a, user_b)
CREATE OR REPLACE FUNCTION public.are_workspace_comembers(user_a uuid, user_b uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.workspace_members wm1
    JOIN public.workspace_members wm2
      ON wm1.workspace_id = wm2.workspace_id
    WHERE wm1.user_id = COALESCE(user_a, auth.uid())
      AND wm2.user_id = user_b
  );
$$;

-- 4) RLS policy: allow co-members to view each other's basic profiles
-- Keep existing policies; add an OR condition via a new policy.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'profiles'
      AND policyname = 'Workspace members can view each other profiles'
  ) THEN
    CREATE POLICY "Workspace members can view each other profiles"
      ON public.profiles
      FOR SELECT
      USING (
        auth.uid() = user_id
        OR public.are_workspace_comembers(auth.uid(), user_id)
      );
  END IF;
END$$;
