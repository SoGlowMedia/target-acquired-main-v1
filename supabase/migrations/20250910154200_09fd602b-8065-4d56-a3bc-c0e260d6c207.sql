-- Drop existing functions to avoid conflicts
DROP FUNCTION IF EXISTS public.get_admin_users_secure();
DROP FUNCTION IF EXISTS public.get_privileged_users_secure();

-- Create the missing admin_revoke_free_access RPC function
CREATE OR REPLACE FUNCTION public.admin_revoke_free_access(p_target_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  caller_user_id UUID;
BEGIN
  caller_user_id := auth.uid();
  
  -- Check if caller is admin or owner
  IF NOT (public.is_admin(caller_user_id) OR public.is_owner(caller_user_id)) THEN
    RAISE EXCEPTION 'Access denied: Admin privileges required';
  END IF;
  
  -- Revoke free access by updating subscriber record
  UPDATE public.subscribers 
  SET admin_granted_access = false,
      admin_granted_by = NULL,
      admin_granted_at = NULL,
      updated_at = NOW()
  WHERE user_id = p_target_user_id;
  
  -- Also remove privileged_member role if they have it
  DELETE FROM public.admin_users 
  WHERE user_id = p_target_user_id 
  AND role = 'privileged_member';
  
  -- Log this action
  INSERT INTO public.subscription_audit_log (
    user_id,
    action,
    performed_by,
    performed_at,
    table_name
  ) VALUES (
    p_target_user_id,
    'REVOKE_FREE_ACCESS',
    caller_user_id,
    NOW(),
    'subscribers'
  );
  
  RETURN true;
END;
$function$;

-- Add trigger to prevent plaintext email reintroduction in workspace_invites
CREATE OR REPLACE FUNCTION public.enforce_encrypted_emails_only()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  -- For new invites, ensure email is encrypted and plaintext is cleared
  IF TG_OP = 'INSERT' THEN
    -- If plaintext email is provided but no encrypted version
    IF NEW.email IS NOT NULL AND NEW.email != '' AND NEW.email_encrypted IS NULL THEN
      -- Get workspace owner for encryption context
      DECLARE
        workspace_owner_id UUID;
      BEGIN
        SELECT owner_id INTO workspace_owner_id
        FROM public.workspaces
        WHERE id = NEW.workspace_id;
        
        IF workspace_owner_id IS NOT NULL THEN
          NEW.email_encrypted := public.encrypt_sensitive_data(NEW.email, workspace_owner_id);
        END IF;
      END;
    END IF;
    
    -- Always clear plaintext email for new records
    NEW.email := '';
  END IF;
  
  -- For updates, prevent reintroduction of plaintext emails
  IF TG_OP = 'UPDATE' THEN
    -- If trying to add plaintext email to existing record, block it
    IF NEW.email IS NOT NULL AND NEW.email != '' AND OLD.email_encrypted IS NOT NULL THEN
      RAISE EXCEPTION 'Cannot add plaintext email to encrypted invite record';
    END IF;
    
    -- If plaintext email is being set, ensure it gets encrypted
    IF NEW.email IS NOT NULL AND NEW.email != '' AND NEW.email != OLD.email THEN
      DECLARE
        workspace_owner_id UUID;
      BEGIN
        SELECT owner_id INTO workspace_owner_id
        FROM public.workspaces
        WHERE id = NEW.workspace_id;
        
        IF workspace_owner_id IS NOT NULL THEN
          NEW.email_encrypted := public.encrypt_sensitive_data(NEW.email, workspace_owner_id);
          NEW.email := ''; -- Clear plaintext
        END IF;
      END;
    END IF;
  END IF;
  
  RETURN NEW;
END;
$function$;

-- Create the trigger
DROP TRIGGER IF EXISTS enforce_encrypted_emails ON public.workspace_invites;
CREATE TRIGGER enforce_encrypted_emails
  BEFORE INSERT OR UPDATE ON public.workspace_invites
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_encrypted_emails_only();

-- Simplify subscribers RLS policies by removing redundant ones
DROP POLICY IF EXISTS "subscribers_service_role_secure_access" ON public.subscribers;

-- Create a single, clear service role policy
CREATE POLICY "subscribers_service_role_controlled_access" 
ON public.subscribers 
FOR ALL 
TO service_role
USING (
  -- Only allow access when:
  -- 1. There's a valid user context in JWT claims, OR
  -- 2. Secure access flag is set by security definer functions
  (current_setting('request.jwt.claims', true)::json ->> 'sub') IS NOT NULL 
  OR current_setting('app.secure_subscriber_access', true) = 'true'
)
WITH CHECK (
  (current_setting('request.jwt.claims', true)::json ->> 'sub') IS NOT NULL 
  OR current_setting('app.secure_subscriber_access', true) = 'true'
);

-- Add function to get all admin users securely (for admin panel)
CREATE OR REPLACE FUNCTION public.get_admin_users_secure()
RETURNS TABLE(
  user_id uuid,
  role text,
  granted_by uuid,
  granted_at timestamp with time zone,
  email_masked text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  -- Check if caller is admin or owner
  IF NOT (public.is_admin(auth.uid()) OR public.is_owner(auth.uid())) THEN
    RAISE EXCEPTION 'Access denied: Admin privileges required';
  END IF;
  
  RETURN QUERY
  SELECT 
    au.user_id,
    au.role::text,
    au.granted_by,
    au.granted_at,
    CASE 
      WHEN public.is_owner(auth.uid()) THEN 
        COALESCE(p.full_name, 'Unknown User')
      ELSE 
        public.mask_email(COALESCE(p.full_name, 'Unknown User'), false)
    END as email_masked
  FROM public.admin_users au
  LEFT JOIN public.profiles p ON p.user_id = au.user_id
  ORDER BY au.granted_at DESC;
END;
$function$;

-- Add function to get privileged users securely  
CREATE OR REPLACE FUNCTION public.get_privileged_users_secure()
RETURNS TABLE(
  user_id uuid,
  access_type text,
  granted_by uuid,
  granted_at timestamp with time zone,
  email_masked text
)
LANGUAGE plpgsql
SECURITY DEFINER  
SET search_path TO 'public'
AS $function$
BEGIN
  -- Check if caller is admin or owner
  IF NOT (public.is_admin(auth.uid()) OR public.is_owner(auth.uid())) THEN
    RAISE EXCEPTION 'Access denied: Admin privileges required';
  END IF;
  
  RETURN QUERY
  SELECT 
    s.user_id,
    CASE 
      WHEN s.admin_granted_access THEN 'admin_granted'::text
      WHEN s.is_trial THEN 'trial'::text
      WHEN s.subscribed THEN 'subscribed'::text
      ELSE 'none'::text
    END as access_type,
    s.admin_granted_by,
    s.admin_granted_at,
    CASE 
      WHEN public.is_owner(auth.uid()) THEN 
        COALESCE(p.full_name, 'Unknown User')
      ELSE 
        public.mask_email(COALESCE(p.full_name, 'Unknown User'), false)
    END as email_masked
  FROM public.subscribers s
  LEFT JOIN public.profiles p ON p.user_id = s.user_id
  WHERE s.admin_granted_access = true 
     OR s.is_trial = true 
     OR s.subscribed = true
  ORDER BY s.updated_at DESC;
END;
$function$;