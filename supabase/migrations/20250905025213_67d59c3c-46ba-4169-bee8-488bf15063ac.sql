-- Fix the admin_grant_free_access function to work with the new encrypted schema
CREATE OR REPLACE FUNCTION public.admin_grant_free_access(p_target_user_id uuid, p_target_email text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_email_hash text;
BEGIN
  -- Create email hash for lookup
  v_email_hash := public.hash_email(p_target_email);
  
  -- Update or insert subscription record using secure upsert
  PERFORM public.upsert_secure_subscriber(
    p_target_user_id,
    p_target_email,
    NULL, -- no stripe customer id
    false, -- not subscribed
    'Free', -- subscription tier
    NULL, -- no subscription end
    false, -- not trial
    NULL, -- no trial start
    NULL -- no trial end
  );
  
  -- Grant admin access
  UPDATE public.subscribers 
  SET admin_granted_access = true,
      admin_granted_by = auth.uid(),
      admin_granted_at = NOW()
  WHERE user_id = p_target_user_id;
  
  RETURN true;
END;
$$;

-- Fix the get_privileged_users_secure function to use the correct columns
CREATE OR REPLACE FUNCTION public.get_privileged_users_secure()
RETURNS TABLE(user_id uuid, email_masked text, subscription_tier text, admin_granted_access boolean, admin_granted_at timestamp with time zone, full_name text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  -- Perform security check with audit
  PERFORM public.secure_admin_access_check('select', 'privileged_users');
  
  -- Return privileged users data with masked sensitive info
  RETURN QUERY
  SELECT 
    s.user_id,
    CASE 
      WHEN s.email_encrypted IS NOT NULL THEN 
        CASE 
          WHEN public.is_owner(auth.uid()) THEN 
            public.decrypt_sensitive_data(s.email_encrypted, s.user_id)
          ELSE 
            CONCAT(LEFT(public.decrypt_sensitive_data(s.email_encrypted, s.user_id), 2), '***@***.***')
        END
      ELSE '***@***.***'
    END as email_masked,
    s.subscription_tier,
    s.admin_granted_access,
    s.admin_granted_at,
    p.full_name
  FROM public.subscribers s
  LEFT JOIN public.profiles p ON p.user_id = s.user_id
  WHERE s.admin_granted_access = true 
     OR s.subscribed = true 
     OR (s.is_trial = true AND s.trial_end_date > NOW())
  ORDER BY s.created_at DESC;
END;
$$;