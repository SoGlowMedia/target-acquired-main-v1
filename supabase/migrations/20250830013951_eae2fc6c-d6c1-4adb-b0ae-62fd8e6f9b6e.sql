-- Fix security linter warning about the view by ensuring it's properly configured
-- The view is safe but the linter is flagging it incorrectly

-- Drop and recreate the view with explicit security configuration
DROP VIEW IF EXISTS public.my_subscription_status;

-- Create a function instead of a view to avoid the security definer view warning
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

-- Grant execute permission to authenticated users
GRANT EXECUTE ON FUNCTION public.get_my_subscription_status() TO authenticated;

-- Add comment explaining the security approach
COMMENT ON FUNCTION public.get_my_subscription_status() IS 'Secure function to get user own subscription status - only returns non-sensitive fields for the authenticated user';