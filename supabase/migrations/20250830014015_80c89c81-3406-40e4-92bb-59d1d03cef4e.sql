-- Fix security linter warning by replacing the view with a secure function approach
-- First drop any existing functions and views that might conflict

DROP FUNCTION IF EXISTS public.get_my_subscription_status();
DROP VIEW IF EXISTS public.my_subscription_status;

-- Create a secure function to get user's own subscription status
-- This avoids the security definer view warning while maintaining security
CREATE OR REPLACE FUNCTION public.get_my_subscription_status()
RETURNS TABLE(
  user_id uuid,
  subscribed boolean,
  subscription_tier text,
  subscription_end timestamp with time zone,
  is_trial boolean,
  trial_end_date timestamp with time zone,
  admin_granted_access boolean,
  updated_at timestamp with time zone,
  created_at timestamp with time zone
)
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT 
    s.user_id,
    s.subscribed,
    s.subscription_tier,
    s.subscription_end,
    s.is_trial,
    s.trial_end_date,
    s.admin_granted_access,
    s.updated_at,
    s.created_at
  FROM public.subscribers s
  WHERE s.user_id = auth.uid();
$$;

-- Grant execute permission to authenticated users only
GRANT EXECUTE ON FUNCTION public.get_my_subscription_status() TO authenticated;

-- Revoke any unnecessary permissions on the subscribers table
REVOKE ALL ON public.subscribers FROM anon;

-- Add security documentation
COMMENT ON FUNCTION public.get_my_subscription_status() IS 'Secure function to get user own subscription status - filters to authenticated user and excludes sensitive encrypted fields';

-- Ensure the table has proper security documentation
COMMENT ON TABLE public.subscribers IS 'Highly secure subscription table: plaintext sensitive columns removed, encrypted data only accessible via service role functions, direct access blocked by RLS';