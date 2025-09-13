-- Fix Google OAuth Tokens Security Issues (Corrected)
-- 1. Add DELETE policy so users can revoke their own tokens
CREATE POLICY "gt_delete_own" ON public.google_tokens
FOR DELETE 
USING (auth.uid() = user_id);

-- 2. Create a function to safely clean up expired tokens (security definer to bypass RLS for cleanup)
CREATE OR REPLACE FUNCTION public.cleanup_expired_google_tokens()
RETURNS INTEGER AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  -- Delete tokens that expired more than 24 hours ago
  DELETE FROM public.google_tokens 
  WHERE expiry_ts < (NOW() - INTERVAL '24 hours');
  
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  
  RETURN deleted_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 3. Create a function for users to safely revoke their own tokens
CREATE OR REPLACE FUNCTION public.revoke_google_oauth_tokens(user_id_param UUID DEFAULT auth.uid())
RETURNS BOOLEAN AS $$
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
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 4. Add an index for better performance on user lookups
CREATE INDEX IF NOT EXISTS idx_google_tokens_user_id ON public.google_tokens(user_id);

-- 5. Add an index for expiry timestamp (without problematic predicate)
CREATE INDEX IF NOT EXISTS idx_google_tokens_expiry ON public.google_tokens(expiry_ts);