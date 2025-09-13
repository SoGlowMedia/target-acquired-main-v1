
-- 1) Ensure RLS is enabled (harmless if already on)
ALTER TABLE public.subscribers ENABLE ROW LEVEL SECURITY;

-- 2) Normalize the "own record" SELECT policy so scanners see a clear, single rule
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE schemaname = 'public' AND tablename = 'subscribers'
      AND policyname = 'Users can view own subscription status safely'
  ) THEN
    EXECUTE 'DROP POLICY "Users can view own subscription status safely" ON public.subscribers';
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE schemaname = 'public' AND tablename = 'subscribers'
      AND policyname = 'subscribers_user_own_data_only'
  ) THEN
    EXECUTE 'DROP POLICY "subscribers_user_own_data_only" ON public.subscribers';
  END IF;
END$$;

CREATE POLICY "subscribers_user_own_data_only"
  ON public.subscribers
  FOR SELECT
  USING (user_id = auth.uid());

-- Keep service_role full access policy (create if missing)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE schemaname = 'public' AND tablename = 'subscribers'
      AND policyname = 'subscribers_service_role_access'
  ) THEN
    EXECUTE $p$
      CREATE POLICY "subscribers_service_role_access"
      ON public.subscribers
      FOR ALL
      TO service_role
      USING (true)
      WITH CHECK (true);
    $p$;
  END IF;
END$$;

-- 3) Harden get_subscriber_status: add explicit authorization checks
CREATE OR REPLACE FUNCTION public.get_subscriber_status(
  p_user_id uuid,
  p_reason text DEFAULT 'service_read'
)
RETURNS TABLE(
  has_access boolean,
  access_type text,
  expires_at timestamptz,
  is_trial boolean,
  trial_expired boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  caller_role text;
  caller_id uuid;
  is_allowed boolean;
BEGIN
  caller_role := coalesce(
    current_setting('request.jwt.claims', true)::json->>'role',
    'authenticated'
  );
  caller_id := auth.uid();

  -- Allow service_role always; allow self; allow admins/owners per admin system
  is_allowed := (caller_role = 'service_role')
             OR (caller_id = p_user_id)
             OR public.is_admin(caller_id)
             OR public.is_owner(caller_id);

  IF NOT is_allowed THEN
    RAISE EXCEPTION 'Access denied: insufficient privileges to read subscription status for this user';
  END IF;

  -- Audit this read access (minimal fields)
  INSERT INTO public.subscription_audit_log (
    user_id,
    action,
    record_id,
    performed_by,
    table_name
  ) VALUES (
    p_user_id,
    'READ_STATUS',
    (SELECT id FROM public.subscribers WHERE user_id = p_user_id LIMIT 1),
    caller_id,
    'subscribers'
  );

  -- Return minimal status via existing logic
  RETURN QUERY
    SELECT * FROM public.has_active_access(p_user_id);
END;
$function$;

-- 4) Lock down EXECUTE privileges on sensitive RPCs
-- Revoke from anon/authenticated/public; grant only to service_role
DO $$
BEGIN
  -- get_subscriber_status(uuid, text)
  IF EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
             WHERE n.nspname = 'public' AND p.proname = 'get_subscriber_status') THEN
    REVOKE EXECUTE ON FUNCTION public.get_subscriber_status(uuid, text) FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.get_subscriber_status(uuid, text) TO service_role;
  END IF;

  -- get_secure_subscription_status(uuid)
  IF EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
             WHERE n.nspname = 'public' AND p.proname = 'get_secure_subscription_status') THEN
    REVOKE EXECUTE ON FUNCTION public.get_secure_subscription_status(uuid) FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.get_secure_subscription_status(uuid) TO service_role;
  END IF;
END$$;

-- 5) Remove auxiliary view that can confuse scanners
DROP VIEW IF EXISTS public.user_subscription_status;

-- 6) Belt-and-braces: ensure no direct table privileges leaked
REVOKE ALL ON TABLE public.subscribers FROM PUBLIC, anon, authenticated;

-- 7) (Optional) Keep safe, auth-scoped RPC available to the frontend
-- get_my_subscription_status() already checks auth.uid() and returns only minimal fields.
-- Ensure authenticated can execute it (safe due to internal checks).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
             WHERE n.nspname = 'public' AND p.proname = 'get_my_subscription_status') THEN
    GRANT EXECUTE ON FUNCTION public.get_my_subscription_status() TO authenticated;
  END IF;
END$$;
