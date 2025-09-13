-- Fix the function overloading issue causing PGRST203 errors
-- Drop the enum version of grant_admin to eliminate ambiguity
-- Keep only the text version which is what the edge function uses

DROP FUNCTION IF EXISTS public.grant_admin(uuid, text, public.app_admin_role);

-- Ensure we only have the text version that works with the edge function
-- This function already exists from the previous migration