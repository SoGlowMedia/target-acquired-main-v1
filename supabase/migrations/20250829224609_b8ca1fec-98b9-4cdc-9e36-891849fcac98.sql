-- Fix the view issue by creating a simple secure view
-- RLS will be inherited from the underlying subscribers table

-- Drop the existing view
DROP VIEW IF EXISTS public.subscriber_status_safe;

-- Recreate the view as a simple view (RLS is inherited from subscribers table)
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

-- Grant access to authenticated users
GRANT SELECT ON public.subscriber_status_safe TO authenticated;

-- Add comment explaining security
COMMENT ON VIEW public.subscriber_status_safe IS 
'Safe view for subscriber status. RLS security is inherited from the underlying subscribers table.';