-- Security hardening migration (fixed)

-- 1. Make ai-planner bucket private
UPDATE storage.buckets 
SET public = false 
WHERE id = 'ai-planner';

-- 2. Fix notification RLS policy - replace system insert with user-specific
DROP POLICY IF EXISTS "System can create notifications" ON public.notifications;
CREATE POLICY "Users can create their own notifications" 
ON public.notifications 
FOR INSERT 
WITH CHECK (user_id = auth.uid());

-- 3. Add unique constraint on workspace invite tokens for security
ALTER TABLE public.workspace_invites 
ADD CONSTRAINT workspace_invites_token_unique UNIQUE (token);

-- 4. Add invite expiry and usage tracking fields
ALTER TABLE public.workspace_invites 
ADD COLUMN expires_at TIMESTAMP WITH TIME ZONE DEFAULT (now() + interval '7 days'),
ADD COLUMN used_at TIMESTAMP WITH TIME ZONE,
ADD COLUMN used_by UUID REFERENCES auth.users(id);

-- 5. Restrict cleanup function to service role only
CREATE OR REPLACE FUNCTION public.cleanup_expired_google_tokens()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  deleted_count INTEGER;
  caller_role TEXT;
BEGIN
  -- Check if caller has service role
  caller_role := coalesce(
    current_setting('request.jwt.claims', true)::json->>'role',
    'authenticated'
  );
  
  IF caller_role != 'service_role' THEN
    RAISE EXCEPTION 'Access denied: service role required for cleanup operations';
  END IF;
  
  -- Delete tokens that expired more than 24 hours ago
  DELETE FROM public.google_tokens 
  WHERE expiry_ts < (NOW() - INTERVAL '24 hours');
  
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  
  RETURN deleted_count;
END;
$function$;

-- 6. Restrict decryption function to service role only  
CREATE OR REPLACE FUNCTION public.get_decrypted_google_tokens(p_user_id uuid DEFAULT auth.uid())
RETURNS TABLE(user_id uuid, access_token text, refresh_token text, token_type text, scope text, expiry_ts timestamp with time zone, created_at timestamp with time zone, updated_at timestamp with time zone)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  caller_role TEXT;
BEGIN
  -- Check if caller has service role
  caller_role := coalesce(
    current_setting('request.jwt.claims', true)::json->>'role',
    'authenticated'
  );
  
  IF caller_role != 'service_role' THEN
    RAISE EXCEPTION 'Access denied: service role required for token decryption';
  END IF;
  
  -- Security check: only allow service role to get any user's tokens
  IF caller_role = 'service_role' AND p_user_id IS NULL THEN
    RAISE EXCEPTION 'User ID required';
  END IF;
  
  RETURN QUERY
  SELECT 
    gt.user_id,
    COALESCE(
      public.decrypt_sensitive_data(gt.access_token_encrypted, gt.user_id),
      gt.access_token -- Fallback for non-encrypted legacy tokens
    )::TEXT as access_token,
    COALESCE(
      public.decrypt_sensitive_data(gt.refresh_token_encrypted, gt.user_id),
      gt.refresh_token -- Fallback for non-encrypted legacy tokens
    )::TEXT as refresh_token,
    gt.token_type,
    gt.scope,
    gt.expiry_ts,
    gt.created_at,
    gt.updated_at
  FROM public.google_tokens gt
  WHERE gt.user_id = p_user_id;
END;
$function$;

-- 7. Create safe token status function for client-side use
CREATE OR REPLACE FUNCTION public.get_google_token_status(p_user_id uuid DEFAULT auth.uid())
RETURNS TABLE(user_id uuid, token_type text, scope text, created_at timestamp with time zone, updated_at timestamp with time zone, expiry_ts timestamp with time zone, status text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  -- Security check: only allow users to get their own token status
  IF p_user_id != auth.uid() THEN
    RAISE EXCEPTION 'Cannot access token status for other users';
  END IF;
  
  RETURN QUERY
  SELECT 
    gt.user_id,
    gt.token_type,
    gt.scope,
    gt.created_at,
    gt.updated_at,
    gt.expiry_ts,
    CASE 
      WHEN gt.expiry_ts > NOW() THEN 'active'::text
      ELSE 'expired'::text
    END as status
  FROM public.google_tokens gt
  WHERE gt.user_id = p_user_id;
END;
$function$;