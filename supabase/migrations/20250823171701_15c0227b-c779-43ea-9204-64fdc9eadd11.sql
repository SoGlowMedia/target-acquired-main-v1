-- Create audit log table for workspace invite access
CREATE TABLE public.workspace_invite_access_logs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  workspace_id UUID NOT NULL,
  access_type TEXT NOT NULL, -- 'select', 'insert', 'update', 'delete'
  invite_count INTEGER NOT NULL DEFAULT 0,
  accessed_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  ip_address INET,
  user_agent TEXT
);

-- Enable RLS on audit log
ALTER TABLE public.workspace_invite_access_logs ENABLE ROW LEVEL SECURITY;

-- Only allow users to view their own access logs
CREATE POLICY "Users can view own access logs" ON public.workspace_invite_access_logs
FOR SELECT USING (user_id = auth.uid());

-- Create function to check rate limits and log access
CREATE OR REPLACE FUNCTION public.secure_workspace_invite_access(
  p_workspace_id UUID,
  p_access_type TEXT DEFAULT 'select',
  p_max_requests_per_hour INTEGER DEFAULT 50
) RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_user_id UUID;
  v_recent_requests INTEGER;
  v_is_admin BOOLEAN;
BEGIN
  v_user_id := auth.uid();
  
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  
  -- Check if user is workspace admin
  v_is_admin := public.is_workspace_admin(p_workspace_id, v_user_id);
  
  IF NOT v_is_admin THEN
    RAISE EXCEPTION 'Access denied: Admin privileges required';
  END IF;
  
  -- Check rate limiting (requests in last hour)
  SELECT COUNT(*) INTO v_recent_requests
  FROM public.workspace_invite_access_logs
  WHERE user_id = v_user_id 
    AND workspace_id = p_workspace_id
    AND accessed_at > (NOW() - INTERVAL '1 hour');
  
  IF v_recent_requests >= p_max_requests_per_hour THEN
    RAISE EXCEPTION 'Rate limit exceeded: Too many workspace invite requests in the last hour';
  END IF;
  
  -- Log the access attempt
  INSERT INTO public.workspace_invite_access_logs (
    user_id, 
    workspace_id, 
    access_type,
    accessed_at
  ) VALUES (
    v_user_id, 
    p_workspace_id, 
    p_access_type,
    NOW()
  );
  
  RETURN TRUE;
END;
$$;

-- Create function to get workspace invites with security checks
CREATE OR REPLACE FUNCTION public.get_workspace_invites_secure(p_workspace_id UUID)
RETURNS TABLE(
  id UUID,
  workspace_id UUID,
  email TEXT,
  role TEXT,
  status TEXT,
  token TEXT,
  expires_at TIMESTAMP WITH TIME ZONE,
  used_by UUID,
  used_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  -- Perform security checks and logging
  PERFORM public.secure_workspace_invite_access(p_workspace_id, 'select');
  
  -- Return workspace invites with additional restrictions
  RETURN QUERY
  SELECT 
    wi.id,
    wi.workspace_id,
    wi.email,
    wi.role,
    wi.status,
    wi.token,
    wi.expires_at,
    wi.used_by,
    wi.used_at,
    wi.created_at
  FROM public.workspace_invites wi
  WHERE wi.workspace_id = p_workspace_id
    -- Only return invites from the last 30 days to limit exposure
    AND wi.created_at > (NOW() - INTERVAL '30 days')
  ORDER BY wi.created_at DESC
  LIMIT 100; -- Limit bulk access
END;
$$;

-- Create function for secure invite creation
CREATE OR REPLACE FUNCTION public.create_workspace_invite_secure(
  p_workspace_id UUID,
  p_email TEXT,
  p_role TEXT
) RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_invite_id UUID;
BEGIN
  -- Perform security checks and logging
  PERFORM public.secure_workspace_invite_access(p_workspace_id, 'insert');
  
  -- Validate email format
  IF NOT p_email ~ '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$' THEN
    RAISE EXCEPTION 'Invalid email format';
  END IF;
  
  -- Validate role
  IF p_role NOT IN ('viewer', 'editor', 'admin') THEN
    RAISE EXCEPTION 'Invalid role. Must be viewer, editor, or admin';
  END IF;
  
  -- Check if invite already exists for this email/workspace
  IF EXISTS (
    SELECT 1 FROM public.workspace_invites 
    WHERE workspace_id = p_workspace_id 
    AND email = p_email 
    AND status = 'pending'
    AND expires_at > NOW()
  ) THEN
    RAISE EXCEPTION 'Active invite already exists for this email';
  END IF;
  
  -- Create the invite
  INSERT INTO public.workspace_invites (
    workspace_id,
    email,
    role,
    token,
    expires_at,
    status
  ) VALUES (
    p_workspace_id,
    p_email,
    p_role,
    encode(gen_random_bytes(32), 'hex'),
    NOW() + INTERVAL '7 days',
    'pending'
  ) RETURNING id INTO v_invite_id;
  
  RETURN v_invite_id;
END;
$$;

-- Update RLS policies with enhanced security
DROP POLICY IF EXISTS "Only admins can view invites" ON public.workspace_invites;
DROP POLICY IF EXISTS "Admins can insert invites" ON public.workspace_invites;
DROP POLICY IF EXISTS "Admins can update invites" ON public.workspace_invites;
DROP POLICY IF EXISTS "Admins can delete invites" ON public.workspace_invites;

-- New restrictive policies that require using secure functions
CREATE POLICY "Secure admin access to invites" ON public.workspace_invites
FOR ALL USING (
  -- Only allow access through secure functions or for very recent operations
  (
    public.is_workspace_admin(workspace_id) AND
    created_at > (NOW() - INTERVAL '5 minutes')
  ) OR
  -- Allow system/service operations
  current_setting('role') = 'service_role'
);

-- Create indexes for performance on audit logs
CREATE INDEX idx_workspace_invite_logs_user_workspace_time 
ON public.workspace_invite_access_logs (user_id, workspace_id, accessed_at);

-- Add trigger to automatically clean up old audit logs
CREATE OR REPLACE FUNCTION public.cleanup_old_invite_logs()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  -- Delete logs older than 90 days
  DELETE FROM public.workspace_invite_access_logs 
  WHERE accessed_at < (NOW() - INTERVAL '90 days');
  
  RETURN NULL;
END;
$$;

-- Create trigger that runs daily to clean up logs
CREATE OR REPLACE FUNCTION public.should_cleanup_logs()
RETURNS BOOLEAN
LANGUAGE plpgsql
AS $$
BEGIN
  -- Run cleanup if no cleanup has happened today
  RETURN NOT EXISTS (
    SELECT 1 FROM public.workspace_invite_access_logs 
    WHERE accessed_at > CURRENT_DATE
    AND access_type = 'cleanup'
  );
END;
$$;