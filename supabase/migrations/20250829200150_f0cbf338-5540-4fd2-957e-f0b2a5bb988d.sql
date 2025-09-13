
-- 1) Tighten RLS policies for subscribers (non-breaking)

-- Drop overly permissive service_role policies
DROP POLICY IF EXISTS service_role_can_select_all_subscriptions ON public.subscribers;
DROP POLICY IF EXISTS service_role_can_insert_subscriptions ON public.subscribers;
DROP POLICY IF EXISTS service_role_can_update_subscriptions ON public.subscribers;

-- Recreate service_role policies with strict role check
CREATE POLICY service_role_can_select_all_subscriptions
  ON public.subscribers
  FOR SELECT
  USING ((current_setting('request.jwt.claims', true)::json->>'role') = 'service_role');

CREATE POLICY service_role_can_insert_subscriptions
  ON public.subscribers
  FOR INSERT
  WITH CHECK ((current_setting('request.jwt.claims', true)::json->>'role') = 'service_role');

CREATE POLICY service_role_can_update_subscriptions
  ON public.subscribers
  FOR UPDATE
  USING ((current_setting('request.jwt.claims', true)::json->>'role') = 'service_role');

-- Preserve existing user policies (select own, delete own) already present:
--   users_can_select_own_subscription (SELECT USING user_id = auth.uid())
--   users_can_delete_own_subscription (DELETE USING user_id = auth.uid())
-- No changes to them here to avoid breakage.


-- 2) Defensive triggers (idempotent creation)

-- Ensure user_id must be present for new and updated records
DROP TRIGGER IF EXISTS ensure_subscription_user_id_insupd ON public.subscribers;
CREATE TRIGGER ensure_subscription_user_id_insupd
  BEFORE INSERT OR UPDATE ON public.subscribers
  FOR EACH ROW
  EXECUTE FUNCTION public.ensure_subscription_user_id();

-- Comprehensive audit logging on all data changes
DROP TRIGGER IF EXISTS subscribers_audit_changes ON public.subscribers;
CREATE TRIGGER subscribers_audit_changes
  AFTER INSERT OR UPDATE OR DELETE ON public.subscribers
  FOR EACH ROW
  EXECUTE FUNCTION public.audit_subscription_changes();
