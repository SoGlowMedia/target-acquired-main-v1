-- Fix security linter warnings: set search_path for functions
-- Update the cleanup function with secure search_path
CREATE OR REPLACE FUNCTION public.cleanup_expired_google_tokens()
RETURNS INTEGER 
LANGUAGE plpgsql 
SECURITY DEFINER 
SET search_path = 'public'
AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  -- Delete tokens that expired more than 24 hours ago
  DELETE FROM public.google_tokens 
  WHERE expiry_ts < (NOW() - INTERVAL '24 hours');
  
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  
  RETURN deleted_count;
END;
$$;

-- Update the revoke function with secure search_path
CREATE OR REPLACE FUNCTION public.revoke_google_oauth_tokens(user_id_param UUID DEFAULT auth.uid())
RETURNS BOOLEAN 
LANGUAGE plpgsql 
SECURITY DEFINER 
SET search_path = 'public'
AS $$
DECLARE
  current_user_id UUID;
BEGIN
  current_user_id := auth.uid();
  
  -- Security check: only allow users to revoke their own tokens
  IF current_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  
  IF current_user_id != user_id_param THEN
    RAISE EXCEPTION 'Cannot revoke tokens for other users';
  END IF;
  
  -- Delete all tokens for the user
  DELETE FROM public.google_tokens 
  WHERE user_id = current_user_id;
  
  RETURN TRUE;
END;
$$;