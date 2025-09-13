-- Fix security warnings: Set search_path for functions to prevent SQL injection
-- Handle dependencies properly by dropping triggers first

-- Drop triggers that depend on the functions
DROP TRIGGER IF EXISTS prevent_user_id_change_trigger ON public.subscribers;
DROP TRIGGER IF EXISTS validate_subscription_data_trigger ON public.subscribers;

-- Now we can safely drop and recreate the functions with proper search_path

-- Fix prevent_user_id_change_in_subscribers function
DROP FUNCTION IF EXISTS public.prevent_user_id_change_in_subscribers();
CREATE OR REPLACE FUNCTION public.prevent_user_id_change_in_subscribers()
RETURNS TRIGGER 
LANGUAGE plpgsql 
SECURITY DEFINER
SET search_path = 'public'
AS $$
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
$$;

-- Fix validate_subscription_data function
DROP FUNCTION IF EXISTS public.validate_subscription_data();
CREATE OR REPLACE FUNCTION public.validate_subscription_data()
RETURNS TRIGGER 
LANGUAGE plpgsql 
SECURITY DEFINER
SET search_path = 'public'
AS $$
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
$$;

-- Fix can_access_subscription_data_secure function
DROP FUNCTION IF EXISTS public.can_access_subscription_data_secure(uuid);
CREATE OR REPLACE FUNCTION public.can_access_subscription_data_secure(target_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = 'public'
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

-- Recreate the triggers with the updated functions
CREATE TRIGGER prevent_user_id_change_trigger
  BEFORE UPDATE ON public.subscribers
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_user_id_change_in_subscribers();

CREATE TRIGGER validate_subscription_data_trigger
  BEFORE INSERT OR UPDATE ON public.subscribers
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_subscription_data();

-- Log the security fixes
INSERT INTO public.subscription_audit_log (
  user_id,
  action,
  table_name,
  new_values,
  performed_by,
  performed_at
) VALUES (
  '00000000-0000-0000-0000-000000000000'::uuid,
  'SECURITY_PATH_FIX',
  'functions',
  jsonb_build_object(
    'functions_fixed', ARRAY[
      'prevent_user_id_change_in_subscribers',
      'validate_subscription_data', 
      'can_access_subscription_data_secure'
    ],
    'triggers_recreated', ARRAY[
      'prevent_user_id_change_trigger',
      'validate_subscription_data_trigger'
    ],
    'security_enhancement', 'Fixed search_path for all subscription-related functions and recreated triggers'
  ),
  auth.uid(),
  NOW()
);