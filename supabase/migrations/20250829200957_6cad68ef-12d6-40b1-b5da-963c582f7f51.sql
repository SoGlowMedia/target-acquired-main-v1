
-- Hardening pack v2 for subscribers privacy and auditing

-- 0) Pre-reqs for hashing
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1) Add privacy-preserving hash for emails (for safe joins/analytics without exposing raw emails)
ALTER TABLE public.subscribers
  ADD COLUMN IF NOT EXISTS email_hash TEXT
  GENERATED ALWAYS AS (encode(digest(email, 'sha256'), 'hex')) STORED;

CREATE INDEX IF NOT EXISTS idx_subscribers_email_hash ON public.subscribers (email_hash);

-- 2) Remove service_role SELECT capability on subscribers entirely (prevents bulk reads)
DROP POLICY IF EXISTS service_role_can_select_all_subscriptions ON public.subscribers;

-- (Existing user policy remains unchanged)
-- users_can_select_own_subscription (SELECT USING user_id = auth.uid())
-- users_can_delete_own_subscription (DELETE USING user_id = auth.uid())

-- 3) Provide an audited, minimal RPC for authorized reads (if needed by trusted service flows)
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
BEGIN
  -- Audit this read access (minimal fields, action name signals read intent)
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
    auth.uid(),
    'subscribers'
  );

  -- Return minimal status via existing logic
  RETURN QUERY
    SELECT * FROM public.has_active_access(p_user_id);
END;
$function$;

-- 4) Tighten audit log RLS
-- Drop existing permissive policies if present
DROP POLICY IF EXISTS service_role_can_view_audit_logs ON public.subscription_audit_log;
DROP POLICY IF EXISTS service_role_can_insert_audit_logs ON public.subscription_audit_log;

-- Allow service_role to insert audit logs
CREATE POLICY service_role_can_insert_audit_logs
  ON public.subscription_audit_log
  FOR INSERT
  WITH CHECK ((current_setting('request.jwt.claims', true)::json->>'role') = 'service_role');

-- Allow users to view their own audit records
CREATE POLICY users_can_view_own_audit_logs
  ON public.subscription_audit_log
  FOR SELECT
  USING (user_id = auth.uid() OR performed_by = auth.uid());

-- Allow service_role to view all audit records
CREATE POLICY service_role_can_view_audit_logs
  ON public.subscription_audit_log
  FOR SELECT
  USING ((current_setting('request.jwt.claims', true)::json->>'role') = 'service_role');

-- 5) Fix admin_users recursion: use function-based policy
DROP POLICY IF EXISTS "Admins can view admin users" ON public.admin_users;

CREATE POLICY "Admins can view admin users"
  ON public.admin_users
  FOR SELECT
  USING (public.is_admin());
