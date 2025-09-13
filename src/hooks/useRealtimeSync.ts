import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export function useRealtimeSync() {
  const queryClient = useQueryClient();

  useEffect(() => {
    // Subscribe to checklist items changes for multi-user sync
    const checklistChannel = supabase
      .channel('checklist_items_changes')
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'checklist_items'
      }, () => {
        // Invalidate all relevant queries when checklist items change
        queryClient.invalidateQueries({ queryKey: ['projects'] });
        queryClient.invalidateQueries({ queryKey: ['tasks-with-performance'] });
        queryClient.invalidateQueries({ queryKey: ['tasks-list'] });
        // Invalidate project tree queries with predicate for string keys
        queryClient.invalidateQueries({ 
          predicate: (query) => 
            query.queryKey[0] === 'gq' && 
            typeof query.queryKey[1] === 'string' && 
            query.queryKey[1].startsWith('project-tree')
        });
      })
      .subscribe();

    // Subscribe to focus sessions changes for timer sync
    const sessionsChannel = supabase
      .channel('focus_sessions_changes')
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'focus_sessions'
      }, () => {
        // Invalidate timer-related queries
        queryClient.invalidateQueries({ queryKey: ['tasks-with-performance'] });
        queryClient.invalidateQueries({ queryKey: ['timer'] });
      })
      .subscribe();

    // Subscribe to projects changes for workspace collaboration
    const projectsChannel = supabase
      .channel('projects_changes')
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'projects'
      }, () => {
        // Invalidate project-related queries
        queryClient.invalidateQueries({ queryKey: ['projects'] });
        queryClient.invalidateQueries({ 
          predicate: (query) => 
            query.queryKey[0] === 'gq' && 
            typeof query.queryKey[1] === 'string' && 
            (query.queryKey[1].startsWith('project-tree') || query.queryKey[1].includes('workspaces'))
        });
      })
      .subscribe();

    // Subscribe to milestones changes for workspace collaboration
    const milestonesChannel = supabase
      .channel('milestones_changes')
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'milestones'
      }, () => {
        // Invalidate milestone-related queries
        queryClient.invalidateQueries({ queryKey: ['projects'] });
        queryClient.invalidateQueries({ queryKey: ['tasks-with-performance'] });
        queryClient.invalidateQueries({ 
          predicate: (query) => 
            query.queryKey[0] === 'gq' && 
            typeof query.queryKey[1] === 'string' && 
            query.queryKey[1].startsWith('project-tree')
        });
      })
      .subscribe();

    return () => {
      supabase.removeChannel(checklistChannel);
      supabase.removeChannel(sessionsChannel);
      supabase.removeChannel(projectsChannel);
      supabase.removeChannel(milestonesChannel);
    };
  }, [queryClient]);
}