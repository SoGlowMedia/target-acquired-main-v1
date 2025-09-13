-- Update RLS policies for admin_users to handle new roles
DROP POLICY IF EXISTS "Admins can view admin users" ON public.admin_users;
CREATE POLICY "Admins and owners can view admin users" 
ON public.admin_users 
FOR SELECT 
USING (public.is_admin() OR public.is_owner());