-- Promote Sophie to owner using case-insensitive email match.
-- Step 1: Update existing admin_users row if present
UPDATE public.admin_users a
SET
  role = 'owner'::public.app_admin_role,
  granted_by = COALESCE(a.granted_by, a.user_id),
  granted_at = NOW()
FROM auth.users u
WHERE a.user_id = u.id
  AND LOWER(u.email) = LOWER('Sophie.catt87@gmail.com');

-- Step 2: Insert owner row if not present
INSERT INTO public.admin_users (user_id, role, granted_by)
SELECT u.id, 'owner'::public.app_admin_role, u.id
FROM auth.users u
LEFT JOIN public.admin_users a ON a.user_id = u.id
WHERE LOWER(u.email) = LOWER('Sophie.catt87@gmail.com')
  AND a.user_id IS NULL;