import { useGuardedQuery } from '@/lib/guardedQuery';
import { supabase } from '@/integrations/supabase/client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/hooks/use-toast';
import { z } from 'zod';

export interface Workspace {
  id: string;
  name: string;
  color: string | null;
  created_at: string;
  owner_id: string;
  workspace_type: 'personal' | 'shared';
  role: string;
  member_count: number;
  project_count: number;
}

export function useMyWorkspaces(workspaceType?: 'personal' | 'shared') {
  const cacheKey = workspaceType ? `my-workspaces-${workspaceType}` : 'my-workspaces';
  
  return useGuardedQuery(async () => {
    let query = supabase
      .from('workspace_members')
      .select(`
        role,
        joined_at,
        workspace:workspaces (
          id,
          name,
          color,
          created_at,
          owner_id,
          workspace_type
        )
      `)
      .order('joined_at', { ascending: false });

    const { data, error } = await query;

    if (error) throw error;

    // Filter out any null workspaces (in case workspace was deleted)
    let validWorkspaces = data.filter(item => item.workspace && item.workspace.id);
    
    // Filter by workspace type if specified
    if (workspaceType) {
      validWorkspaces = validWorkspaces.filter(item => item.workspace.workspace_type === workspaceType);
    }
    
    // If no valid workspaces, return empty array
    if (validWorkspaces.length === 0) {
      return [];
    }

    // Get project counts for each workspace
    const workspaceIds = validWorkspaces.map(item => item.workspace.id);
    
    const { data: projectCounts, error: projectError } = await supabase
      .from('projects')
      .select('workspace_id')
      .in('workspace_id', workspaceIds);

    if (projectError) throw projectError;

    // Get member counts for each workspace
    const { data: memberCounts, error: memberError } = await supabase
      .from('workspace_members')
      .select('workspace_id')
      .in('workspace_id', workspaceIds);

    if (memberError) throw memberError;

    // Count projects and members by workspace
    const projectCountMap = (projectCounts || []).reduce((acc, project) => {
      acc[project.workspace_id] = (acc[project.workspace_id] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const memberCountMap = (memberCounts || []).reduce((acc, member) => {
      acc[member.workspace_id] = (acc[member.workspace_id] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    return validWorkspaces.map(item => ({
      id: item.workspace.id,
      name: item.workspace.name,
      color: item.workspace.color,
      created_at: item.workspace.created_at,
      owner_id: item.workspace.owner_id,
      workspace_type: item.workspace.workspace_type as 'personal' | 'shared',
      role: item.role,
      member_count: memberCountMap[item.workspace.id] || 0,
      project_count: projectCountMap[item.workspace.id] || 0,
    }));
  }, [cacheKey]);
}

export function useCreateWorkspace() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({ name, color, workspaceType = 'shared' }: { name: string; color?: string; workspaceType?: 'personal' | 'shared' }) => {
      const { data, error } = await supabase.rpc('create_workspace_with_owner', {
        p_name: name,
        p_color: color || null,
        p_workspace_type: workspaceType,
      });

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['gq'] }); // Invalidate all workspace queries
      toast({ title: 'Workspace created successfully' });
    },
    onError: (error) => {
      console.error('Create workspace error:', error);
      toast({ 
        title: 'Failed to create workspace', 
        description: error.message,
        variant: 'destructive' 
      });
    },
  });
}

export interface WorkspaceMember {
  user_id: string;
  role: string;
  joined_at: string;
  profiles: {
    full_name: string | null;
    avatar_url: string | null;
  } | null;
}

// Be forgiving with date format (RPC may return 'YYYY-MM-DD HH:mm:ss+00')
const WorkspaceMemberSchema = z.object({
  user_id: z.string().uuid(),
  role: z.enum(['owner', 'admin', 'editor', 'viewer']).catch('viewer'),
  joined_at: z.string().catch(() => new Date().toISOString()),
  full_name: z.string().nullable().catch(null),
  avatar_url: z.string().nullable().catch(null)
});

export function useWorkspaceMembers(workspaceId: string) {
  return useGuardedQuery(async () => {
    // Always return WorkspaceMember[] - never throw or return other types
    if (!workspaceId) return [] as WorkspaceMember[];
    
    console.log('Fetching workspace members for:', workspaceId);
    
    const { data, error } = await supabase.rpc('get_workspace_members_with_profiles', {
      workspace_id_param: workspaceId
    });

    // Normalize hook output: always return empty array on any error
    if (error || !Array.isArray(data)) {
      console.warn('useWorkspaceMembers error or invalid data:', error, data);
      return [] as WorkspaceMember[];
    }

    console.log('Raw RPC data:', data);

    // Safe ISO date coercion with extra validation and fallback
    const coerceIsoSafe = (s: unknown): string => {
      if (typeof s !== 'string' || !s?.trim()) return new Date().toISOString();
      try {
        const withT = s.includes('T') ? s : s.replace(' ', 'T');
        const d = new Date(withT);
        return isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
      } catch {
        return new Date().toISOString();
      }
    };

    // Safe role normalization
    const coerceRole = (r: unknown): string => {
      const role = String(r || 'viewer').toLowerCase();
      return ['owner', 'admin', 'editor', 'viewer'].includes(role) ? role : 'viewer';
    };

    // Bulletproof RPC result validation - handle all possible return shapes
    const validMembers = Array.isArray(data) ? data.reduce((acc: WorkspaceMember[], raw: any) => {
      // Extra safety: validate each field exists and is reasonable
      if (!raw || typeof raw !== 'object' || raw === null) {
        console.warn('Skipping null/invalid member row:', raw);
        return acc;
      }
      
      const res = WorkspaceMemberSchema.safeParse({
        user_id: raw.user_id,
        role: raw.role,
        joined_at: raw.joined_at,
        full_name: raw.full_name ?? null,
        avatar_url: raw.avatar_url ?? null,
      });
      
      if (!res.success || !res.data.user_id?.trim()) {
        console.warn('Invalid member row discarded:', raw, res.error?.flatten?.());
        return acc;
      }
      
      acc.push({
        user_id: res.data.user_id.trim(),
        role: coerceRole(res.data.role),
        joined_at: coerceIsoSafe(res.data.joined_at),
        profiles: {
          full_name: res.data.full_name?.trim() || null,
          avatar_url: res.data.avatar_url?.trim() || null,
        },
      });
      return acc;
    }, []) : [];

    console.log('Validated members:', validMembers);
    return validMembers;
  }, ['workspace-members', workspaceId]);
}

export function useUpdateWorkspace() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: async ({ workspaceId, name, color }: { workspaceId: string; name?: string; color?: string }) => {
      const updateData: any = {};
      if (name !== undefined) updateData.name = name;
      if (color !== undefined) updateData.color = color;
      
      const { error } = await supabase
        .from('workspaces')
        .update(updateData)
        .eq('id', workspaceId);
      
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['gq', 'my-workspaces'] });
      queryClient.invalidateQueries({ queryKey: ['gq'] });
      toast({ title: 'Workspace updated successfully' });
    },
    onError: (error) => {
      toast({ 
        title: 'Failed to update workspace', 
        description: error.message,
        variant: 'destructive' 
      });
    }
  });
}

export function useDeleteWorkspace() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: async ({ workspaceId }: { workspaceId: string }) => {
      const { data, error } = await supabase.rpc('delete_workspace_cascade', {
        workspace_id_param: workspaceId
      });
      
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['gq', 'my-workspaces'] });
      queryClient.invalidateQueries({ queryKey: ['gq'] });
      toast({ title: 'Workspace deleted successfully' });
    },
    onError: (error) => {
      toast({ 
        title: 'Failed to delete workspace', 
        description: error.message,
        variant: 'destructive' 
      });
    }
  });
}