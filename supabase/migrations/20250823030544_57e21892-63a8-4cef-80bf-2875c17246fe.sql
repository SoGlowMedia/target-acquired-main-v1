-- Create foreign key constraint from workspace_members.user_id to profiles.user_id
-- with the exact name expected by the embedded join
ALTER TABLE public.workspace_members 
ADD CONSTRAINT workspace_members_user_id_fkey 
FOREIGN KEY (user_id) REFERENCES public.profiles(user_id) ON DELETE CASCADE;