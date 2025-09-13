-- Fix critical security vulnerabilities in subscribers table RLS policies

-- First, drop existing problematic policies
DROP POLICY IF EXISTS "insert_subscription" ON public.subscribers;
DROP POLICY IF EXISTS "Service role can update subscriptions" ON public.subscribers;
DROP POLICY IF EXISTS "users_can_view_own_subscription_only" ON public.subscribers;

-- Make user_id NOT NULL for better security (allow existing NULL values but prevent new ones)
-- Note: We don't alter existing NULL values to avoid breaking existing data
ALTER TABLE public.subscribers 
DROP CONSTRAINT IF EXISTS subscribers_user_id_not_null_for_new_records;
ALTER TABLE public.subscribers 
ADD CONSTRAINT subscribers_user_id_not_null_for_new_records 
CHECK (user_id IS NOT NULL OR created_at < NOW());

-- Create secure RLS policies

-- 1. SELECT: Users can only view their own subscription data
CREATE POLICY "users_can_select_own_subscription" ON public.subscribers
FOR SELECT
TO authenticated
USING (user_id = auth.uid());

-- 2. INSERT: Only service role can insert (for edge functions)
CREATE POLICY "service_role_can_insert_subscriptions" ON public.subscribers
FOR INSERT
TO service_role
WITH CHECK (true);

-- 3. UPDATE: Only service role can update (for edge functions)
CREATE POLICY "service_role_can_update_subscriptions" ON public.subscribers
FOR UPDATE
TO service_role
USING (true);

-- 4. DELETE: Users can delete their own subscription data
CREATE POLICY "users_can_delete_own_subscription" ON public.subscribers
FOR DELETE
TO authenticated
USING (user_id = auth.uid());

-- 5. Additional service role SELECT policy for administrative functions
CREATE POLICY "service_role_can_select_all_subscriptions" ON public.subscribers
FOR SELECT
TO service_role
USING (true);

-- Create a security function to validate subscription data access
CREATE OR REPLACE FUNCTION public.can_access_subscription_data(target_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  user_role text;
BEGIN
  -- Get the current role (avoiding reserved word 'current_role')
  user_role := coalesce(
    current_setting('request.jwt.claims', true)::json->>'role',
    'authenticated'
  );
  
  -- Service role can access any subscription data
  IF user_role = 'service_role' THEN
    RETURN true;
  END IF;
  
  -- Regular users can only access their own data
  IF auth.uid() = target_user_id THEN
    RETURN true;
  END IF;
  
  -- Deny access by default
  RETURN false;
END;
$$;

-- Add a trigger to ensure user_id is always set for new records
CREATE OR REPLACE FUNCTION public.ensure_subscription_user_id()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Ensure user_id is set for new records
  IF NEW.user_id IS NULL THEN
    -- Only allow service role to create records without explicit user_id
    IF coalesce(current_setting('request.jwt.claims', true)::json->>'role', 'authenticated') != 'service_role' THEN
      RAISE EXCEPTION 'user_id is required for subscription records';
    END IF;
  END IF;
  
  RETURN NEW;
END;
$$;

-- Drop trigger if it exists and recreate
DROP TRIGGER IF EXISTS ensure_subscription_user_id_trigger ON public.subscribers;
CREATE TRIGGER ensure_subscription_user_id_trigger
  BEFORE INSERT ON public.subscribers
  FOR EACH ROW
  EXECUTE FUNCTION public.ensure_subscription_user_id();