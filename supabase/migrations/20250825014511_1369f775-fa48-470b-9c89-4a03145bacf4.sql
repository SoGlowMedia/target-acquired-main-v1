-- Fix function search path security issue
CREATE OR REPLACE FUNCTION public.log_workspace_invite_access()
RETURNS TRIGGER 
LANGUAGE plpgsql 
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  -- Log direct table access attempts (should only be service_role)
  IF (current_setting('request.jwt.claims', true)::json ->> 'role') != 'service_role' THEN
    -- This should never happen with proper RLS, but log it for security monitoring
    INSERT INTO public.workspace_invite_access_logs (
      user_id, 
      workspace_id, 
      access_type,
      accessed_at
    ) VALUES (
      auth.uid(), 
      COALESCE(NEW.workspace_id, OLD.workspace_id), 
      'unauthorized_direct_access_attempt',
      NOW()
    );
  END IF;
  
  RETURN COALESCE(NEW, OLD);
END;
$$;