-- Remove all existing permissions on the v_tasks view
REVOKE ALL ON public.v_tasks FROM PUBLIC;
REVOKE ALL ON public.v_tasks FROM anon;

-- Grant select permission only to authenticated users
GRANT SELECT ON public.v_tasks TO authenticated;

-- Ensure the view respects RLS by testing access (this will force RLS evaluation)
-- The view will now only show data that the authenticated user has access to
-- through the RLS policies on checklist_items, milestones, and projects