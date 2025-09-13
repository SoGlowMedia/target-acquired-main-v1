-- SECURITY FIX: Remove 5-minute email harvesting window and implement strict access controls

-- Drop the existing policy that has the vulnerable 5-minute window
DROP POLICY IF EXISTS "Restrict direct email access to workspace invites" ON public.workspace_invites;

-- Create new restrictive policy that completely prevents direct table access
-- Only service role (for edge functions) and the secure functions should access this table
CREATE POLICY "Block direct email access - use secure functions only"
ON public.workspace_invites
FOR SELECT
USING (
  -- Only allow service role for edge functions - no user access to raw table
  (current_setting('request.jwt.claims', true)::json->>'role' = 'service_role')
);

-- Create policy for INSERT - only admins can create invites
CREATE POLICY "Admins can create invites through secure functions"
ON public.workspace_invites
FOR INSERT
WITH CHECK (
  -- Only allow service role for edge functions - ensures all inserts go through secure functions
  (current_setting('request.jwt.claims', true)::json->>'role' = 'service_role')
);

-- Create policy for UPDATE - only for invite acceptance/usage
CREATE POLICY "Allow invite usage updates through secure functions"
ON public.workspace_invites
FOR UPDATE
USING (
  -- Only allow service role for edge functions
  (current_setting('request.jwt.claims', true)::json->>'role' = 'service_role')
);

-- Create policy for DELETE - only admins through secure functions
CREATE POLICY "Admins can delete invites through secure functions"
ON public.workspace_invites
FOR DELETE
USING (
  -- Only allow service role for edge functions
  (current_setting('request.jwt.claims', true)::json->>'role' = 'service_role')
);

-- Update the existing "Secure admin access to invites" policy to be more restrictive
DROP POLICY IF EXISTS "Secure admin access to invites" ON public.workspace_invites;
CREATE POLICY "No direct access - use secure functions only"
ON public.workspace_invites
FOR ALL
USING (
  -- Force all access through secure functions by only allowing service role
  (current_setting('request.jwt.claims', true)::json->>'role' = 'service_role')
);

-- Enhance the secure function to add additional logging for security monitoring
CREATE OR REPLACE FUNCTION public.get_workspace_invites_secure(p_workspace_id uuid)
RETURNS TABLE(
  id uuid, 
  workspace_id uuid, 
  email text, 
  role text, 
  status text, 
  token text, 
  expires_at timestamp with time zone, 
  used_by uuid, 
  used_at timestamp with time zone, 
  created_at timestamp with time zone
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_user_id UUID;
  v_is_owner BOOLEAN := FALSE;
  v_is_admin BOOLEAN := FALSE;
BEGIN
  v_user_id := auth.uid();
  
  -- Enhanced security: Perform strict admin/owner verification
  PERFORM public.secure_workspace_invite_access(p_workspace_id, 'select');
  
  -- Check if user is workspace owner
  SELECT EXISTS (
    SELECT 1 FROM public.workspaces w 
    WHERE w.id = p_workspace_id 
    AND w.owner_id = v_user_id
  ) INTO v_is_owner;
  
  -- Check if user is workspace admin (owner or admin member)
  SELECT public.is_workspace_admin(p_workspace_id, v_user_id) INTO v_is_admin;
  
  -- Additional security: Only allow owners and admins
  IF NOT v_is_admin THEN
    RAISE EXCEPTION 'Access denied: Only workspace owners and admins can view invites';
  END IF;
  
  -- Log this access attempt for security monitoring
  INSERT INTO public.workspace_invite_access_logs (
    user_id, 
    workspace_id, 
    access_type,
    accessed_at
  ) VALUES (
    v_user_id, 
    p_workspace_id, 
    'secure_function_access',
    NOW()
  );
  
  -- Return workspace invites with appropriate email masking
  -- Only workspace owners see full emails, admins see masked
  RETURN QUERY
  SELECT 
    wi.id,
    wi.workspace_id,
    public.mask_email(wi.email, v_is_owner) as email,
    wi.role,
    wi.status,
    CASE 
      WHEN v_is_owner THEN wi.token 
      ELSE '***masked***' 
    END as token,
    wi.expires_at,
    wi.used_by,
    wi.used_at,
    wi.created_at
  FROM public.workspace_invites wi
  WHERE wi.workspace_id = p_workspace_id
    -- Security: Only return recent invites to limit exposure
    AND wi.created_at > (NOW() - INTERVAL '30 days')
    -- Security: Only return active or recently used invites
    AND (wi.status IN ('pending', 'accepted') OR wi.used_at > (NOW() - INTERVAL '7 days'))
  ORDER BY wi.created_at DESC
  LIMIT 50; -- Reduced limit for security
END;
$$;

-- Add comprehensive security comments
COMMENT ON POLICY "Block direct email access - use secure functions only" ON public.workspace_invites IS 
'SECURITY: Prevents direct table access to stop email harvesting. All access must go through secure functions with proper authorization, rate limiting, and audit logging.';

COMMENT ON FUNCTION public.get_workspace_invites_secure(uuid) IS 
'SECURITY ENHANCED: Secure function with strict admin verification, email masking, comprehensive logging, and no direct table access window that could be exploited for email harvesting.';