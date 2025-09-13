-- Drop the existing foreign key constraint
ALTER TABLE public.workspace_members 
DROP CONSTRAINT workspace_members_user_id_fkey;

-- Recreate it pointing to profiles.user_id instead of auth.users
ALTER TABLE public.workspace_members 
ADD CONSTRAINT workspace_members_user_id_fkey 
FOREIGN KEY (user_id) REFERENCES public.profiles(user_id) ON DELETE CASCADE;