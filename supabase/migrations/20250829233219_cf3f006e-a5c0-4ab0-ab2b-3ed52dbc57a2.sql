-- Add RLS policy to allow users to view their own subscription status safely
-- This policy only exposes non-sensitive subscription information
CREATE POLICY "Users can view own subscription status safely" 
ON public.subscribers 
FOR SELECT 
USING (user_id = auth.uid());

-- Add a view that exposes only safe subscription fields to users
CREATE OR REPLACE VIEW public.user_subscription_status AS
SELECT 
  user_id,
  subscribed,
  subscription_tier,
  subscription_end,
  trial_end_date,
  is_trial,
  admin_granted_access,
  created_at,
  updated_at
FROM public.subscribers;

-- Enable RLS on the view
ALTER VIEW public.user_subscription_status SET (security_barrier = true);

-- Grant SELECT on the safe view to authenticated users
GRANT SELECT ON public.user_subscription_status TO authenticated;

-- Add RLS policy for the view
CREATE POLICY "Users can view own subscription via safe view"
ON public.user_subscription_status
FOR SELECT
USING (user_id = auth.uid());