import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthProvider';

export const useUserRole = () => {
  const { user } = useAuth();

  const isOwnerQuery = useQuery({
    queryKey: ['is-owner', user?.id],
    queryFn: async () => {
      if (!user?.id) return false;
      const { data, error } = await supabase.rpc('is_owner', { user_id_param: user.id });
      if (error) throw error;
      return data as boolean;
    },
    enabled: !!user?.id,
  });

  const isAdminQuery = useQuery({
    queryKey: ['is-admin', user?.id],
    queryFn: async () => {
      if (!user?.id) return false;
      const { data, error } = await supabase.rpc('is_admin', { user_id_param: user.id });
      if (error) throw error;
      return data as boolean;
    },
    enabled: !!user?.id,
  });

  return {
    isOwner: isOwnerQuery.data ?? false,
    isAdmin: isAdminQuery.data ?? false,
    isPrivileged: (isOwnerQuery.data ?? false) || (isAdminQuery.data ?? false),
    isLoading: isOwnerQuery.isLoading || isAdminQuery.isLoading,
  };
};