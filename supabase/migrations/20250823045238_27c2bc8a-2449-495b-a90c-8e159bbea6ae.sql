-- Fix Google OAuth Tokens Security Issues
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
  
  -- Log the cleanup for security auditing
  INSERT INTO public.notifications (user_id, title, message, type)
  SELECT 
    user_id,
    'OAuth Token Cleanup',
    'Expired Google OAuth tokens have been automatically cleaned up for security.',
    'info'
  FROM (
    SELECT DISTINCT user_id 
    FROM public.google_tokens 
    WHERE expiry_ts < (NOW() - INTERVAL '1 hour')
    LIMIT 50 -- Prevent spam
  ) users;
  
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
  
  -- Log the revocation for security auditing
  INSERT INTO public.notifications (user_id, title, message, type)
  VALUES (
    current_user_id,
    'OAuth Tokens Revoked',
    'Your Google OAuth tokens have been successfully revoked.',
    'info'
  );
  
  RETURN TRUE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 4. Add a constraint to ensure user_id cannot be null (security hardening)
ALTER TABLE public.google_tokens 
ALTER COLUMN user_id SET NOT NULL;

-- 5. Add an index for better performance and security on user lookups
CREATE INDEX IF NOT EXISTS idx_google_tokens_user_id ON public.google_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_google_tokens_expiry ON public.google_tokens(expiry_ts) WHERE expiry_ts < NOW();

-- 6. Create a view for safer token access (without exposing full tokens)
CREATE OR REPLACE VIEW public.google_token_status AS
SELECT 
  user_id,
  token_type,
  scope,
  created_at,
  updated_at,
  expiry_ts,
  CASE 
    WHEN expiry_ts > NOW() THEN 'active'
    ELSE 'expired'
  END as status,
  -- Only show partial token for debugging (security)
  LEFT(access_token, 10) || '...' as token_preview
FROM public.google_tokens
WHERE user_id = auth.uid(); -- RLS-like protection built into view

-- Add RLS to the view as well
ALTER VIEW public.google_token_status ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own token status" ON public.google_token_status
FOR SELECT USING (auth.uid() = user_id);