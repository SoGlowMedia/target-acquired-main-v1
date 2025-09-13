-- SECURITY FIX: Simplify and strengthen RLS policies for subscribers table
-- This addresses the finding: "Subscription Data Could Be Exposed to Unauthorized Users"

-- First, drop all existing policies on subscribers table to start clean
DROP POLICY IF EXISTS "subscribers_block_authenticated_delete" ON public.subscribers;
DROP POLICY IF EXISTS "subscribers_block_authenticated_insert" ON public.subscribers;
DROP POLICY IF EXISTS "subscribers_block_authenticated_update" ON public.subscribers;
DROP POLICY IF EXISTS "subscribers_block_public_access" ON public.subscribers;
DROP POLICY IF EXISTS "subscribers_service_role_full_access" ON public.subscribers;
DROP POLICY IF EXISTS "subscribers_user_read_own_basic_status" ON public.subscribers;

-- Create comprehensive, simplified RLS policies

-- 1. ABSOLUTE BLOCK for anonymous users (highest priority)
CREATE POLICY "subscribers_block_anonymous_access" ON public.subscribers
  FOR ALL
  TO anon
  USING (false)
  WITH CHECK (false);

-- 2. Service role gets full access (for edge functions)
CREATE POLICY "subscribers_service_role_access" ON public.subscribers
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- 3. Authenticated users can only read their own basic subscription status
CREATE POLICY "subscribers_user_read_own_status" ON public.subscribers
  FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid() AND
    auth.uid() IS NOT NULL
  );

-- 4. Explicitly block all write operations for authenticated users
-- (only service role should perform writes)
CREATE POLICY "subscribers_block_user_insert" ON public.subscribers
  FOR INSERT
  TO authenticated
  WITH CHECK (false);

CREATE POLICY "subscribers_block_user_update" ON public.subscribers
  FOR UPDATE
  TO authenticated
  USING (false)
  WITH CHECK (false);

CREATE POLICY "subscribers_block_user_delete" ON public.subscribers
  FOR DELETE
  TO authenticated
  USING (false);

-- Add comprehensive comments for documentation
COMMENT ON POLICY "subscribers_block_anonymous_access" ON public.subscribers IS 
  'SECURITY: Absolute block for anonymous users to prevent any access to payment data';
COMMENT ON POLICY "subscribers_service_role_access" ON public.subscribers IS 
  'SERVICE: Full access for service role to manage subscriptions via edge functions';
COMMENT ON POLICY "subscribers_user_read_own_status" ON public.subscribers IS 
  'USER: Authenticated users can only read their own subscription status';
COMMENT ON POLICY "subscribers_block_user_insert" ON public.subscribers IS 
  'SECURITY: Prevent authenticated users from inserting subscription data';
COMMENT ON POLICY "subscribers_block_user_update" ON public.subscribers IS 
  'SECURITY: Prevent authenticated users from updating subscription data';
COMMENT ON POLICY "subscribers_block_user_delete" ON public.subscribers IS 
  'SECURITY: Prevent authenticated users from deleting subscription data';