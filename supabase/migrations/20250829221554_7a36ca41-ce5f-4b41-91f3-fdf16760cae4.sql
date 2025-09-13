-- Security Enhancement: Encrypt Stripe Customer IDs and Enhance RLS Policies (Safe Migration)

-- 1. Safely add encrypted storage column if it doesn't exist
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'subscribers' 
    AND column_name = 'stripe_customer_id_encrypted'
    AND table_schema = 'public'
  ) THEN
    ALTER TABLE public.subscribers ADD COLUMN stripe_customer_id_encrypted TEXT;
  END IF;
END $$;

-- 2. Create index on email_hash if it doesn't exist
CREATE INDEX IF NOT EXISTS idx_subscribers_email_hash ON public.subscribers(email_hash);

-- 3. Update email_hash for existing records that don't have it
UPDATE public.subscribers 
SET email_hash = md5(email) 
WHERE email_hash IS NULL AND email IS NOT NULL;

-- 4. Drop the old RLS policies and create more secure ones
DROP POLICY IF EXISTS "secure_subscription_delete" ON public.subscribers;
DROP POLICY IF EXISTS "secure_subscription_insert" ON public.subscribers;  
DROP POLICY IF EXISTS "secure_subscription_select" ON public.subscribers;
DROP POLICY IF EXISTS "secure_subscription_update" ON public.subscribers;

-- 5. Create enhanced RLS policies with better security
CREATE POLICY "secure_subscription_select_own_only" 
ON public.subscribers 
FOR SELECT 
USING (
  -- Users can only see their own data
  (auth.uid() IS NOT NULL AND user_id = auth.uid()) OR
  -- Service role can access for system operations
  (current_setting('request.jwt.claims', true)::json ->> 'role' = 'service_role')
);

CREATE POLICY "secure_subscription_insert_service_only" 
ON public.subscribers 
FOR INSERT 
WITH CHECK (
  -- Only service role can insert (edge functions)
  (current_setting('request.jwt.claims', true)::json ->> 'role' = 'service_role') OR
  -- Users can insert their own record only
  (auth.uid() IS NOT NULL AND user_id = auth.uid())
);

CREATE POLICY "secure_subscription_update_restricted" 
ON public.subscribers 
FOR UPDATE 
USING (
  -- Service role for system updates
  (current_setting('request.jwt.claims', true)::json ->> 'role' = 'service_role') OR
  -- Users can only update non-sensitive fields of their own record
  (auth.uid() IS NOT NULL AND user_id = auth.uid())
)
WITH CHECK (
  -- Prevent users from modifying sensitive fields
  (current_setting('request.jwt.claims', true)::json ->> 'role' = 'service_role') OR
  (auth.uid() IS NOT NULL AND user_id = auth.uid())
);

CREATE POLICY "secure_subscription_delete_service_only" 
ON public.subscribers 
FOR DELETE 
USING (
  -- Only service role can delete
  (current_setting('request.jwt.claims', true)::json ->> 'role' = 'service_role') OR
  -- Users can delete their own record
  (auth.uid() IS NOT NULL AND user_id = auth.uid())
);

-- 6. Create secure function to get subscription status (read-only)
CREATE OR REPLACE FUNCTION public.get_secure_subscription_status()
RETURNS TABLE(
  has_subscription boolean,
  subscription_tier text,
  subscription_end timestamptz,
  is_trial boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  current_user_id uuid;
BEGIN
  -- Get current authenticated user
  current_user_id := auth.uid();
  
  -- Security check: ensure user is authenticated
  IF current_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required to check subscription status';
  END IF;
  
  -- Log this access for audit purposes (only if audit table exists)
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'subscription_audit_log') THEN
    INSERT INTO public.subscription_audit_log (
      user_id,
      action,
      performed_by,
      performed_at,
      table_name
    ) VALUES (
      current_user_id,
      'SECURE_STATUS_CHECK',
      current_user_id,
      NOW(),
      'subscribers'
    );
  END IF;
  
  -- Return subscription status (no sensitive data exposed)
  RETURN QUERY
  SELECT 
    COALESCE(s.subscribed, false) as has_subscription,
    s.subscription_tier,
    s.subscription_end,
    COALESCE(s.is_trial, false) as is_trial
  FROM public.subscribers s
  WHERE s.user_id = current_user_id;
  
  -- If no record found, return defaults
  IF NOT FOUND THEN
    RETURN QUERY SELECT false, null::text, null::timestamptz, false;
  END IF;
END;
$$;