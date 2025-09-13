-- Fix security definer view issue
-- Remove security barrier from the view and use RLS instead

-- Drop the existing view
DROP VIEW IF EXISTS public.subscriber_status_safe;

-- Recreate the view without security_barrier
CREATE OR REPLACE VIEW public.subscriber_status_safe AS
SELECT 
  user_id,
  subscribed,
  subscription_tier,
  subscription_end,
  is_trial,
  trial_end_date,
  admin_granted_access,
  updated_at,
  created_at
FROM public.subscribers;

-- Enable RLS on the view properly
ALTER VIEW public.subscriber_status_safe ENABLE ROW LEVEL SECURITY;

-- Create RLS policy for the view
CREATE POLICY "subscriber_status_safe_own_records" ON public.subscriber_status_safe
FOR SELECT
USING (user_id = auth.uid());

-- Grant access to the view
GRANT SELECT ON public.subscriber_status_safe TO authenticated;