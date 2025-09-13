-- Security fix: Revoke execute permissions on sensitive subscription functions from public roles

-- First, revoke execute on administrative functions from anon and authenticated roles
REVOKE EXECUTE ON FUNCTION public.admin_grant_free_access(uuid, text) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.admin_revoke_free_access(uuid) FROM anon, authenticated; 
REVOKE EXECUTE ON FUNCTION public.has_active_access(uuid) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.grant_free_trial(uuid, text) FROM anon, authenticated;

-- Grant execute only to service_role for administrative functions
GRANT EXECUTE ON FUNCTION public.admin_grant_free_access(uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_revoke_free_access(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.has_active_access(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.grant_free_trial(uuid, text) TO service_role;

-- Ensure user-facing functions are properly scoped
-- These functions should only be available to authenticated users and only return the user's own data
REVOKE EXECUTE ON FUNCTION public.get_own_subscription_status() FROM anon;
GRANT EXECUTE ON FUNCTION public.get_own_subscription_status() TO authenticated;

REVOKE EXECUTE ON FUNCTION public.get_my_subscription_status() FROM anon; 
GRANT EXECUTE ON FUNCTION public.get_my_subscription_status() TO authenticated;

-- Audit functions should be service_role only
REVOKE EXECUTE ON FUNCTION public.can_access_subscription_data(uuid) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.can_access_subscription_data(uuid) TO service_role;

REVOKE EXECUTE ON FUNCTION public.can_access_subscription_data_secure(uuid) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.can_access_subscription_data_secure(uuid) TO service_role;