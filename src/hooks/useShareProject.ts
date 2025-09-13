import { useMutation, useQueryClient, useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { useGuardedQuery } from '@/lib/guardedQuery';

export function useShareProject() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: async ({ 
      projectId, 
      workspaceId 
    }: { 
      projectId: string; 
      workspaceId: string; 
    }) => {
      const { error } = await supabase
        .from('projects')
        .update({ workspace_id: workspaceId })
        .eq('id', projectId);
      
      if (error) throw error;
    },
    onSuccess: () => {
      // Invalidate both personal and workspace project caches
      queryClient.invalidateQueries({ queryKey: ['gq'] });
      toast({ title: 'Project shared successfully' });
    },
    onError: (error) => {
      toast({ 
        title: 'Failed to share project', 
        description: error.message,
        variant: 'destructive' 
      });
    }
  });
}

export function useMakeProjectPersonal() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: async ({ projectId }: { projectId: string }) => {
      const { error } = await supabase
        .from('projects')
        .update({ workspace_id: null })
        .eq('id', projectId);
      
      if (error) throw error;
    },
    onSuccess: () => {
      // Invalidate both personal and workspace project caches
      queryClient.invalidateQueries({ queryKey: ['gq'] });
      toast({ title: 'Project moved to personal' });
    },
    onError: (error) => {
      toast({ 
        title: 'Failed to make project personal', 
        description: error.message,
        variant: 'destructive' 
      });
    }
  });
}

export function useSearchUsers() {
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: async ({ username }: { username: string }) => {
      const { data, error } = await supabase
        .from('profiles')
        .select('user_id, username, full_name, avatar_url')
        .ilike('username', `%${username}%`)
        .not('username', 'is', null)
        .limit(5);
      
      if (error) throw error;
      return data;
    },
    onError: (error) => {
      console.error('Search users error:', error);
      toast({
        title: 'Search failed',
        description: 'Failed to search users. Please try again.',
        variant: 'destructive'
      });
    }
  });
}

export function useInviteToWorkspace() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: async ({ 
      workspaceId, 
      userId, 
      role 
    }: { 
      workspaceId: string; 
      userId: string; 
      role: 'editor' | 'admin';
    }) => {
      const { error } = await supabase
        .from('workspace_members')
        .insert({
          workspace_id: workspaceId,
          user_id: userId,
          role: role
        });
      
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['gq'] });
      toast({ title: 'User invited to workspace successfully' });
    },
    onError: (error) => {
      toast({ 
        title: 'Failed to invite user', 
        description: error.message,
        variant: 'destructive' 
      });
    }
  });
}