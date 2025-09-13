-- Security Enhancement Phase 1: Subscribers Table Security
-- Create a secure view for subscribers that masks sensitive data
CREATE OR REPLACE VIEW public.subscriber_status_safe AS
SELECT 
  user_id,
  subscribed,
  is_trial,
  trial_end_date,
  subscription_end,
  subscription_tier,
  admin_granted_access,
  created_at,
  updated_at,
  -- Mask sensitive data
  CASE 
    WHEN email IS NOT NULL THEN CONCAT(LEFT(email, 2), '***@***.***')
    ELSE NULL 
  END as email_masked,
  CASE 
    WHEN stripe_customer_id IS NOT NULL THEN 'cus_***'
    ELSE NULL 
  END as stripe_customer_masked
FROM public.subscribers;

-- Grant access to the secure view
GRANT SELECT ON public.subscriber_status_safe TO authenticated;

-- Enhanced admin audit function with rate limiting
CREATE OR REPLACE FUNCTION public.secure_admin_access_check(
  operation_type text DEFAULT 'read',
  target_resource text DEFAULT 'admin_data',
  max_operations_per_hour integer DEFAULT 100
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  current_user_id uuid;
  recent_operations integer;
  is_admin_user boolean;
BEGIN
  current_user_id := auth.uid();
  
  IF current_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  
  -- Check if user is admin or owner
  is_admin_user := public.is_admin(current_user_id) OR public.is_owner(current_user_id);
  
  IF NOT is_admin_user THEN
    -- Log unauthorized access attempt
    INSERT INTO public.subscription_audit_log (
      user_id,
      action,
      performed_by,
      performed_at,
      table_name
    ) VALUES (
      current_user_id,
      'UNAUTHORIZED_ADMIN_ACCESS_ATTEMPT',
      current_user_id,
      NOW(),
      'admin_users'
    );
    
    RAISE EXCEPTION 'Access denied: Admin privileges required';
  END IF;
  
  -- Rate limiting check
  SELECT COUNT(*) INTO recent_operations
  FROM public.subscription_audit_log
  WHERE performed_by = current_user_id 
    AND performed_at > (NOW() - INTERVAL '1 hour')
    AND action LIKE '%ADMIN%';
  
  IF recent_operations >= max_operations_per_hour THEN
    RAISE EXCEPTION 'Rate limit exceeded: Too many admin operations in the last hour';
  END IF;
  
  -- Log the admin access
  INSERT INTO public.subscription_audit_log (
    user_id,
    action,
    performed_by,
    performed_at,
    table_name
  ) VALUES (
    current_user_id,
    'SECURE_ADMIN_ACCESS_' || UPPER(operation_type),
    current_user_id,
    NOW(),
    target_resource
  );
  
  RETURN TRUE;
END;
$$;

-- Create secure admin view with minimal data exposure
CREATE OR REPLACE VIEW public.admin_users_safe AS
SELECT 
  au.user_id,
  au.role,
  au.created_at,
  au.granted_at,
  -- Only show granted_by if user is owner
  CASE 
    WHEN public.is_owner(auth.uid()) THEN au.granted_by
    ELSE NULL 
  END as granted_by,
  -- Include safe profile data
  p.full_name,
  -- Mask email for non-owners
  CASE 
    WHEN public.is_owner(auth.uid()) THEN p.id::text
    ELSE CONCAT(LEFT(p.id::text, 8), '***')
  END as user_id_display
FROM public.admin_users au
LEFT JOIN public.profiles p ON p.user_id = au.user_id
WHERE public.secure_admin_access_check('read', 'admin_users_safe');

-- Create secure function to get admin list with audit
CREATE OR REPLACE FUNCTION public.get_admin_users_secure()
RETURNS TABLE(
  user_id uuid,
  role public.app_admin_role,
  created_at timestamptz,
  granted_at timestamptz,
  granted_by uuid,
  full_name text,
  user_id_display text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  -- Perform security check with audit
  PERFORM public.secure_admin_access_check('select', 'admin_users');
  
  -- Return admin users data
  RETURN QUERY
  SELECT 
    au.user_id,
    au.role,
    au.created_at,
    au.granted_at,
    CASE 
      WHEN public.is_owner(auth.uid()) THEN au.granted_by
      ELSE NULL 
    END as granted_by,
    p.full_name,
    CASE 
      WHEN public.is_owner(auth.uid()) THEN p.user_id::text
      ELSE CONCAT(LEFT(p.user_id::text, 8), '***')
    END as user_id_display
  FROM public.admin_users au
  LEFT JOIN public.profiles p ON p.user_id = au.user_id
  ORDER BY au.created_at DESC;
END;
$$;

-- Create secure function to get privileged users with audit
CREATE OR REPLACE FUNCTION public.get_privileged_users_secure()
RETURNS TABLE(
  user_id uuid,
  email_masked text,
  subscription_tier text,
  admin_granted_access boolean,
  admin_granted_at timestamptz,
  full_name text
)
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
      WHEN s.email IS NOT NULL THEN CONCAT(LEFT(s.email, 2), '***@***.***')
      ELSE NULL 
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