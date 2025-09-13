-- Security Fix: Tighten RLS policies for subscribers table to prevent unauthorized access

-- Drop existing problematic policies
DROP POLICY IF EXISTS "secure_service_role_insert" ON public.subscribers;
DROP POLICY IF EXISTS "secure_service_role_update" ON public.subscribers;
DROP POLICY IF EXISTS "secure_users_delete_own" ON public.subscribers;
DROP POLICY IF EXISTS "secure_users_view_own_subscription" ON public.subscribers;

-- Create secure INSERT policy
-- Only service role OR users inserting their own record
CREATE POLICY "secure_subscription_insert" ON public.subscribers
FOR INSERT
WITH CHECK (
  -- Service role can insert any record
  (current_setting('request.jwt.claims', true)::json ->> 'role' = 'service_role')
  OR
  -- Regular users can only insert their own subscription record
  (auth.uid() IS NOT NULL AND user_id = auth.uid())
);

-- Create secure UPDATE policy  
-- Only service role OR users updating their own record
CREATE POLICY "secure_subscription_update" ON public.subscribers
FOR UPDATE
USING (
  -- Service role can update any record
  (current_setting('request.jwt.claims', true)::json ->> 'role' = 'service_role')
  OR
  -- Regular users can only update their own subscription record
  (auth.uid() IS NOT NULL AND user_id = auth.uid())
)
WITH CHECK (
  -- Service role can update any record
  (current_setting('request.jwt.claims', true)::json ->> 'role' = 'service_role')
  OR
  -- Regular users can only update their own subscription record  
  (auth.uid() IS NOT NULL AND user_id = auth.uid())
);

-- Create secure SELECT policy
-- Users can only view their own subscription data
CREATE POLICY "secure_subscription_select" ON public.subscribers
FOR SELECT
USING (
  -- Service role can read any record (for admin functions)
  (current_setting('request.jwt.claims', true)::json ->> 'role' = 'service_role')
  OR
  -- Regular users can only read their own subscription data
  (auth.uid() IS NOT NULL AND user_id = auth.uid())
);

-- Create secure DELETE policy
-- Only allow users to delete their own records OR service role
CREATE POLICY "secure_subscription_delete" ON public.subscribers
FOR DELETE
USING (
  -- Service role can delete any record (for cleanup/admin operations)
  (current_setting('request.jwt.claims', true)::json ->> 'role' = 'service_role')
  OR
  -- Regular users can only delete their own subscription record
  (auth.uid() IS NOT NULL AND user_id = auth.uid())
);

-- Add additional security: Create trigger to ensure user_id cannot be changed in updates
CREATE OR REPLACE FUNCTION public.prevent_user_id_change_in_subscribers()
RETURNS TRIGGER AS $$
BEGIN
  -- Prevent changing user_id in existing records (except for service role)
  IF OLD.user_id IS DISTINCT FROM NEW.user_id AND 
     coalesce(current_setting('request.jwt.claims', true)::json ->> 'role', 'authenticated') != 'service_role' THEN
    RAISE EXCEPTION 'Cannot change user_id in subscription records';
  END IF;
  
  -- Ensure user_id is always set for new records
  IF NEW.user_id IS NULL THEN
    RAISE EXCEPTION 'user_id cannot be null in subscription records';
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create trigger to enforce user_id constraints
DROP TRIGGER IF EXISTS prevent_user_id_change_trigger ON public.subscribers;
CREATE TRIGGER prevent_user_id_change_trigger
  BEFORE UPDATE ON public.subscribers
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_user_id_change_in_subscribers();

-- Add data validation trigger to ensure email matches user context when possible
CREATE OR REPLACE FUNCTION public.validate_subscription_data()
RETURNS TRIGGER AS $$
DECLARE
  caller_role TEXT;
BEGIN
  caller_role := coalesce(
    current_setting('request.jwt.claims', true)::json ->> 'role',
    'authenticated'
  );
  
  -- Only validate for non-service role operations
  IF caller_role != 'service_role' THEN
    -- Ensure user cannot create/update subscription for different user
    IF NEW.user_id != auth.uid() THEN
      RAISE EXCEPTION 'Cannot create or update subscription records for other users';
    END IF;
    
    -- Basic email format validation
    IF NEW.email IS NOT NULL AND NEW.email !~ '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$' THEN
      RAISE EXCEPTION 'Invalid email format in subscription record';
    END IF;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create trigger for data validation
DROP TRIGGER IF EXISTS validate_subscription_data_trigger ON public.subscribers;
CREATE TRIGGER validate_subscription_data_trigger
  BEFORE INSERT OR UPDATE ON public.subscribers
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_subscription_data();

-- Create additional security function to check subscription access permissions
CREATE OR REPLACE FUNCTION public.can_access_subscription_data_secure(target_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
AS $$
DECLARE
  caller_role text;
  caller_id uuid;
BEGIN
  -- Get current user and role
  caller_id := auth.uid();
  caller_role := coalesce(
    current_setting('request.jwt.claims', true)::json ->> 'role',
    'authenticated'  
  );
  
  -- Service role can access any subscription data
  IF caller_role = 'service_role' THEN
    RETURN true;
  END IF;
  
  -- Must be authenticated
  IF caller_id IS NULL THEN
    RETURN false;
  END IF;
  
  -- Users can only access their own subscription data
  IF caller_id = target_user_id THEN
    RETURN true;
  END IF;
  
  -- Admins can access subscription data for admin functions
  IF EXISTS (
    SELECT 1 FROM public.admin_users 
    WHERE user_id = caller_id 
    AND role IN ('owner', 'admin')
  ) THEN
    RETURN true;
  END IF;
  
  -- Deny access by default
  RETURN false;
END;
$$;

-- Add comment explaining the security measures
COMMENT ON TABLE public.subscribers IS 
'Secure subscribers table with strict RLS policies. Contains sensitive payment data - access restricted to subscription owners, service role, and authorized admins only.';

-- Log this security enhancement
INSERT INTO public.subscription_audit_log (
  user_id,
  action,
  table_name,
  new_values,
  performed_by,
  performed_at
) VALUES (
  '00000000-0000-0000-0000-000000000000'::uuid, -- System user for security operations
  'SECURITY_POLICY_ENHANCEMENT',
  'subscribers', 
  jsonb_build_object(
    'enhancement', 'Tightened RLS policies',
    'policies_updated', ARRAY['INSERT', 'UPDATE', 'SELECT', 'DELETE'],
    'triggers_added', ARRAY['prevent_user_id_change', 'validate_subscription_data'],
    'security_level', 'HIGH'
  ),
  auth.uid(),
  NOW()
);