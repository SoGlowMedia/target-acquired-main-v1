-- Fix the role to owner (the previous update didn't work due to enum constraints)
UPDATE public.admin_users 
SET role = 'owner'::public.app_admin_role
WHERE user_id = '9ac7423a-b86e-4e30-8e15-ef1a25a90c83';