-- Comprehensive security lockdown - tighten all RLS policies

-- 1. Subscribers table - Make it completely private except for user's own data
DROP POLICY IF EXISTS "Users can view own subscription status safely" ON public.subscribers;
DROP POLICY IF EXISTS "Service role can manage all subscriber data" ON public.subscribers;
DROP POLICY IF EXISTS "subscribers_service_role_full_access" ON public.subscribers;

-- Only allow users to see their own data, nothing else
CREATE POLICY "subscribers_user_own_data_only"
ON public.subscribers
FOR SELECT
USING (auth.uid() IS NOT NULL AND user_id = auth.uid());

-- Service role has full access for edge functions
CREATE POLICY "subscribers_service_role_access"
ON public.subscribers
FOR ALL
USING (current_setting('request.jwt.claims', true)::json->>'role' = 'service_role')
WITH CHECK (current_setting('request.jwt.claims', true)::json->>'role' = 'service_role');

-- Block all other operations
CREATE POLICY "subscribers_block_public_insert"
ON public.subscribers
FOR INSERT
WITH CHECK (false);

CREATE POLICY "subscribers_block_public_update"
ON public.subscribers
FOR UPDATE
USING (false);

CREATE POLICY "subscribers_block_public_delete"
ON public.subscribers
FOR DELETE
USING (false);

-- 2. Profiles table - Restrict to authenticated users only
DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
DROP POLICY IF EXISTS "Workspace members can view coworker profiles" ON public.profiles;
DROP POLICY IF EXISTS "Limited public username visibility" ON public.profiles;

-- Only authenticated users can see any profiles
CREATE POLICY "profiles_authenticated_users_only"
ON public.profiles
FOR SELECT
USING (
  auth.uid() IS NOT NULL 
  AND (
    -- Own profile
    user_id = auth.uid()
    -- OR workspace coworkers only
    OR are_workspace_comembers(auth.uid(), user_id)
  )
);

-- Users can only modify their own profile
CREATE POLICY "profiles_own_data_modify"
ON public.profiles
FOR ALL
USING (auth.uid() IS NOT NULL AND user_id = auth.uid())
WITH CHECK (auth.uid() IS NOT NULL AND user_id = auth.uid());

-- 3. Admin users table - Extremely restrictive
DROP POLICY IF EXISTS "Admins and owners can view admin users" ON public.admin_users;
DROP POLICY IF EXISTS "Service role can manage admin users" ON public.admin_users;

-- Only admins and owners can see admin data
CREATE POLICY "admin_users_admin_access_only"
ON public.admin_users
FOR SELECT
USING (
  auth.uid() IS NOT NULL
  AND (is_admin(auth.uid()) OR is_owner(auth.uid()))
);

-- Service role access for admin operations
CREATE POLICY "admin_users_service_role_access"
ON public.admin_users
FOR ALL
USING (current_setting('request.jwt.claims', true)::json->>'role' = 'service_role')
WITH CHECK (current_setting('request.jwt.claims', true)::json->>'role' = 'service_role');

-- Block all other access
CREATE POLICY "admin_users_block_public_access"
ON public.admin_users
FOR ALL
USING (false)
WITH CHECK (false);

-- 4. Integrations table - User owns their data only
DROP POLICY IF EXISTS "Users can create their own integrations" ON public.integrations;
DROP POLICY IF EXISTS "Users can delete their own integrations" ON public.integrations;
DROP POLICY IF EXISTS "Users can update their own integrations" ON public.integrations;
DROP POLICY IF EXISTS "Users can view their own integrations" ON public.integrations;

-- Completely private - only user and service role
CREATE POLICY "integrations_user_own_data_only"
ON public.integrations
FOR ALL
USING (
  auth.uid() IS NOT NULL 
  AND (
    user_id = auth.uid()
    OR current_setting('request.jwt.claims', true)::json->>'role' = 'service_role'
  )
)
WITH CHECK (
  auth.uid() IS NOT NULL 
  AND (
    user_id = auth.uid()
    OR current_setting('request.jwt.claims', true)::json->>'role' = 'service_role'
  )
);

-- 5. Security audit log - Admin and service role only
CREATE POLICY "security_audit_log_restricted_access"
ON public.security_audit_log
FOR SELECT
USING (
  current_setting('request.jwt.claims', true)::json->>'role' = 'service_role'
  OR is_admin(auth.uid())
  OR is_owner(auth.uid())
);

-- Block all modifications except service role
CREATE POLICY "security_audit_log_service_role_insert"
ON public.security_audit_log
FOR INSERT
WITH CHECK (current_setting('request.jwt.claims', true)::json->>'role' = 'service_role');

-- 6. Add a function to validate authentication state
CREATE OR REPLACE FUNCTION public.ensure_authenticated()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required for this operation';
  END IF;
  RETURN true;
END;
$$;

-- 7. Create a function to safely check if user has subscription access
CREATE OR REPLACE FUNCTION public.user_has_subscription_access()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  user_access RECORD;
BEGIN
  -- Must be authenticated
  IF auth.uid() IS NULL THEN
    RETURN false;
  END IF;
  
  SELECT 
    COALESCE(s.subscribed, false) OR COALESCE(s.admin_granted_access, false) OR (s.is_trial = true AND s.trial_end_date > NOW()) as has_access
  INTO user_access
  FROM public.subscribers s
  WHERE s.user_id = auth.uid();
  
  RETURN COALESCE(user_access.has_access, false);
END;
$$;