-- Fix the missing unique constraint on subscribers.user_id
-- This is causing the 42P10 error in admin_grant_free_access function

-- First, remove any duplicate user_id rows, keeping the most recent one
DELETE FROM public.subscribers s1
USING public.subscribers s2
WHERE s1.user_id = s2.user_id 
  AND s1.created_at < s2.created_at;

-- Now add the unique constraint on user_id
ALTER TABLE public.subscribers 
ADD CONSTRAINT subscribers_user_id_unique UNIQUE (user_id);