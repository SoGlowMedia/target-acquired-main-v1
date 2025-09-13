-- Add profile visibility controls
ALTER TABLE public.profiles 
ADD COLUMN IF NOT EXISTS profile_visibility text NOT NULL DEFAULT 'private'
CHECK (profile_visibility IN ('private', 'workspace', 'public'));

-- Add index for better performance
CREATE INDEX IF NOT EXISTS idx_profiles_visibility 
ON public.profiles(profile_visibility) WHERE profile_visibility != 'private';

-- Update profiles RLS policies to use visibility controls
DROP POLICY IF EXISTS "Users can view profiles" ON public.profiles;
DROP POLICY IF EXISTS "profiles_authenticated_users_only" ON public.profiles;

-- New visibility-based profile access policy
CREATE POLICY "profiles_visibility_based_access" ON public.profiles
FOR SELECT USING (
  -- Self access always allowed
  (auth.uid() = user_id) OR
  -- Workspace visibility: only workspace co-members can see
  (profile_visibility = 'workspace' AND auth.uid() IS NOT NULL AND are_workspace_comembers(auth.uid(), user_id)) OR
  -- Public visibility: any authenticated user can see
  (profile_visibility = 'public' AND auth.uid() IS NOT NULL)
);

-- Move extensions from public to extensions schema for security
CREATE SCHEMA IF NOT EXISTS extensions;
-- Note: Extension migration requires manual intervention by admin