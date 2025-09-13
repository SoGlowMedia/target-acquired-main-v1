-- Create RPC function to get workspace members with profiles
CREATE OR REPLACE FUNCTION public.get_workspace_members_with_profiles(workspace_id_param uuid)
RETURNS TABLE (
  user_id uuid,
  role text,
  joined_at timestamp with time zone,
  full_name text,
  avatar_url text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Check if the requesting user is a member of the workspace
  IF NOT public.is_workspace_member(workspace_id_param, auth.uid()) THEN
    RAISE EXCEPTION 'Access denied: You are not a member of this workspace';
  END IF;
  
  -- Return workspace members with their profile data
  RETURN QUERY
  SELECT 
    wm.user_id,
    wm.role,
    wm.joined_at,
    p.full_name,
    p.avatar_url
  FROM public.workspace_members wm
  LEFT JOIN public.profiles p ON p.user_id = wm.user_id
  WHERE wm.workspace_id = workspace_id_param
  ORDER BY wm.joined_at ASC;
END;
$$;