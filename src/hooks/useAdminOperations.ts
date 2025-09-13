import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';

export interface AdminUser {
  user_id: string;
  role: 'owner' | 'admin' | 'privileged_member';
  granted_at: string;
  granted_by: string;
  email_masked: string;
}

export interface PrivilegedUser {
  user_id: string;
  access_type: string;
  granted_at: string;
  granted_by: string;
  email_masked: string;
}

export const useAdminUsers = () => {
  return useQuery({
    queryKey: ['admin-users'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_admin_users_secure');
      if (error) throw error;
      return data.map((admin: any) => ({
        user_id: admin.user_id,
        role: admin.role,
        granted_at: admin.granted_at,
        granted_by: admin.granted_by,
        email_masked: admin.email_masked,
      })) as AdminUser[];
    },
  });
};

export const usePrivilegedUsers = () => {
  return useQuery({
    queryKey: ['privileged-users'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_privileged_users_secure');
      if (error) throw error;
      return data.map((user: any) => ({
        user_id: user.user_id,
        access_type: user.access_type,
        granted_at: user.granted_at,
        granted_by: user.granted_by,
        email_masked: user.email_masked,
      })) as PrivilegedUser[];
    },
  });
};

export const useAddAdmin = () => {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async ({ email, role }: { email: string; role: string }) => {
      const { data, error } = await supabase.functions.invoke('admin-add-admin', {
        body: { email: email.trim().toLowerCase(), role }
      });
      if (error) throw error;
      
      // Check if the response indicates an error
      if (data && data.error) {
        const errorObj = new Error(data.error);
        (errorObj as any).code = data.code;
        throw errorObj;
      }
      
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      queryClient.invalidateQueries({ queryKey: ['privileged-users'] });
      toast({
        title: "Success",
        description: "Privileged access granted successfully",
      });
    },
    onError: (error: any) => {
      // Don't show toast for user not found - component handles this
      if (!error.message?.includes('No user found') && error.code !== 'USER_NOT_FOUND') {
        toast({
          title: "Error",
          description: error.message || "Failed to grant privileged access",
          variant: "destructive",
        });
      }
      throw error; // Re-throw for component to handle
    },
  });
};

export const useRemoveAdmin = () => {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async (userId: string) => {
      const { data, error } = await supabase.functions.invoke('admin-remove-admin', {
        body: { userId }
      });
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      queryClient.invalidateQueries({ queryKey: ['privileged-users'] });
      toast({
        title: "Success",
        description: "Admin role revoked successfully",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });
};

export const useRevokeAccess = () => {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async (userId: string) => {
      const { data, error } = await supabase.functions.invoke('admin-revoke-access', {
        body: { userId }
      });
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['privileged-users'] });
      toast({
        title: "Success",
        description: "Free access revoked successfully",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });
};

export const useInviteUser = () => {
  return useMutation({
    mutationFn: async (email: string) => {
      const { data, error } = await supabase.functions.invoke('admin-invite-user', {
        body: { email }
      });
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      toast({
        title: "Success",
        description: "Invitation sent. After they sign up, return here and click Grant Access.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });
};