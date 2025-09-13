-- Final security fixes - corrected version

-- 1. Fix function search paths for security functions (already done in previous migration)

-- 2. Ensure subscribers table has proper RLS policies
-- Drop existing policies and recreate to ensure proper application
DROP POLICY IF EXISTS "Users can view own subscription status safely" ON public.subscribers;

-- Recreate the user access policy
CREATE POLICY "Users can view own subscription status safely" 
ON public.subscribers 
FOR SELECT 
USING (user_id = auth.uid());

-- Add service role policy for complete management
CREATE POLICY "Service role can manage all subscriber data"
ON public.subscribers
FOR ALL
TO service_role
USING (true)
WITH CHECK (true);

-- 3. Create a secure function to get subscription status for frontend use
CREATE OR REPLACE FUNCTION public.get_my_subscription_status()
RETURNS TABLE(
  has_access BOOLEAN,
  access_type TEXT,
  expires_at TIMESTAMPTZ,
  subscription_tier TEXT,
  is_trial BOOLEAN,
  trial_end_date TIMESTAMPTZ
) 
LANGUAGE plpgsql 
SECURITY DEFINER 
SET search_path = public
AS $$
DECLARE
  current_user_id UUID;
BEGIN
  current_user_id := auth.uid();
  
  IF current_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  RETURN QUERY
  SELECT 
    CASE 
      WHEN s.admin_granted_access = true THEN true
      WHEN s.subscribed = true AND (s.subscription_end IS NULL OR s.subscription_end > NOW()) THEN true
      WHEN s.is_trial = true AND s.trial_end_date > NOW() THEN true
      ELSE false
    END as has_access,
    CASE
      WHEN s.admin_granted_access = true THEN 'admin_grant'
      WHEN s.subscribed = true THEN 'subscription'
      WHEN s.is_trial = true AND s.trial_end_date > NOW() THEN 'trial'
      ELSE 'none'
    END as access_type,
    COALESCE(s.subscription_end, s.trial_end_date) as expires_at,
    s.subscription_tier,
    COALESCE(s.is_trial, false) as is_trial,
    s.trial_end_date
  FROM public.subscribers s
  WHERE s.user_id = current_user_id;

  -- If no record found, return default values indicating no access
  IF NOT FOUND THEN
    RETURN QUERY SELECT false, 'none'::TEXT, NULL::TIMESTAMPTZ, NULL::TEXT, false, NULL::TIMESTAMPTZ;
  END IF;
END;
$$;

-- 4. Create a safe view for subscription status (without RLS as views don't support it)
CREATE OR REPLACE VIEW public.user_subscription_status AS
SELECT 
  user_id,
  CASE 
    WHEN admin_granted_access = true THEN 'Admin Grant'
    WHEN subscribed = true THEN subscription_tier
    WHEN is_trial = true AND trial_end_date > NOW() THEN 'Trial'
    ELSE 'Free'
  END as access_level,
  CASE
    WHEN admin_granted_access = true THEN true
    WHEN subscribed = true AND (subscription_end IS NULL OR subscription_end > NOW()) THEN true
    WHEN is_trial = true AND trial_end_date > NOW() THEN true
    ELSE false
  END as has_access,
  COALESCE(subscription_end, trial_end_date) as expires_at,
  is_trial
FROM public.subscribers
WHERE user_id = auth.uid(); -- Built-in security filter

-- Grant access to authenticated users only
REVOKE ALL ON public.user_subscription_status FROM PUBLIC;
GRANT SELECT ON public.user_subscription_status TO authenticated;

-- 5. Enhanced workspace invite security
-- The workspace_invites table already has proper RLS, let's just add a comment for clarity
COMMENT ON TABLE public.workspace_invites IS 'Workspace invitations with RLS policies restricting access to workspace members only';

-- 6. Create an admin function to check subscription data securely
CREATE OR REPLACE FUNCTION public.admin_check_subscription_data(p_user_id UUID)
RETURNS TABLE(
  user_id UUID,
  has_subscription BOOLEAN,
  subscription_tier TEXT,
  is_admin_granted BOOLEAN
)
LANGUAGE plpgsql 
SECURITY DEFINER 
SET search_path = public
AS $$
BEGIN
  -- Only admins can call this function
  IF NOT (is_admin(auth.uid()) OR is_owner(auth.uid())) THEN
    RAISE EXCEPTION 'Access denied: admin privileges required';
  END IF;

  RETURN QUERY
  SELECT 
    s.user_id,
    COALESCE(s.subscribed, false) OR COALESCE(s.admin_granted_access, false),
    s.subscription_tier,
    COALESCE(s.admin_granted_access, false)
  FROM public.subscribers s
  WHERE s.user_id = p_user_id;
END;
$$;

-- 7. Ensure all sensitive functions have proper search paths
CREATE OR REPLACE FUNCTION public.encrypt_sensitive_data(data_to_encrypt text, user_context uuid)
RETURNS text 
LANGUAGE plpgsql 
SECURITY DEFINER 
SET search_path = public, extensions
AS $$
DECLARE
  user_salt text;
  encryption_key text;
  encrypted_data text;
BEGIN
  -- Validate inputs
  IF data_to_encrypt IS NULL OR data_to_encrypt = '' THEN
    RETURN NULL;
  END IF;
  
  IF user_context IS NULL THEN
    RAISE EXCEPTION 'User context is required for encryption';
  END IF;
  
  -- Generate user-specific salt
  user_salt := encode(hmac(user_context::text, 'encryption_salt_key', 'sha256'), 'hex');
  
  -- Derive encryption key from user context
  encryption_key := encode(hmac(user_context::text || user_salt, 'master_encryption_key', 'sha256'), 'hex');
  
  -- Encrypt the data using AES
  encrypted_data := encode(
    encrypt_iv(
      data_to_encrypt::bytea,
      decode(encryption_key, 'hex'),
      decode(substring(encryption_key from 1 for 32), 'hex'),
      'aes-cbc'
    ),
    'base64'
  );
  
  RETURN encrypted_data;
END;
$$;

CREATE OR REPLACE FUNCTION public.decrypt_sensitive_data(encrypted_data text, user_context uuid)
RETURNS text 
LANGUAGE plpgsql 
SECURITY DEFINER 
SET search_path = public, extensions
AS $$
DECLARE
  user_salt text;
  encryption_key text;
  decrypted_data text;
BEGIN
  -- Validate inputs
  IF encrypted_data IS NULL OR encrypted_data = '' THEN
    RETURN NULL;
  END IF;
  
  IF user_context IS NULL THEN
    RAISE EXCEPTION 'User context is required for decryption';
  END IF;
  
  -- Generate user-specific salt (same as encryption)
  user_salt := encode(hmac(user_context::text, 'encryption_salt_key', 'sha256'), 'hex');
  
  -- Derive encryption key from user context (same as encryption)
  encryption_key := encode(hmac(user_context::text || user_salt, 'master_encryption_key', 'sha256'), 'hex');
  
  -- Decrypt the data
  BEGIN
    decrypted_data := convert_from(
      decrypt_iv(
        decode(encrypted_data, 'base64'),
        decode(encryption_key, 'hex'),
        decode(substring(encryption_key from 1 for 32), 'hex'),
        'aes-cbc'
      ),
      'UTF8'
    );
  EXCEPTION WHEN OTHERS THEN
    -- Return null for invalid decryption attempts
    RETURN NULL;
  END;
  
  RETURN decrypted_data;
END;
$$;