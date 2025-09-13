import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';

export function useResetTaskTime() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({ itemId }: { itemId: string }) => {
      const { error } = await supabase
        .from('focus_sessions')
        .delete()
        .eq('checklist_item_id', itemId);

      if (error) throw error;
    },
    onMutate: async ({ itemId }) => {
      // Cancel any outgoing refetches
      await queryClient.cancelQueries({ queryKey: ['projects'] });
      await queryClient.cancelQueries({ queryKey: ['tasks-list'] });

      // Snapshot the previous values
      const previousProjects = queryClient.getQueryData(['projects']);
      const previousTasks = queryClient.getQueryData(['tasks-list']);

      // Optimistically update projects data
      queryClient.setQueryData(['projects'], (old: any) => {
        if (!old) return old;
        
        return old.map((project: any) => ({
          ...project,
          milestones: project.milestones?.map((milestone: any) => ({
            ...milestone,
            checklist_items: milestone.checklist_items?.map((item: any) => 
              item.id === itemId 
                ? { ...item, actual_minutes: 0 }
                : item
            )
          }))
        }));
      });

      // Optimistically update tasks data
      queryClient.setQueryData(['tasks-list'], (old: any) => {
        if (!old || !Array.isArray(old)) return old;
        
        return old.map((task: any) => 
          task.checklist_id === itemId 
            ? { ...task, actual_minutes: 0 }
            : task
        );
      });

      // Return context for rollback
      return { previousProjects, previousTasks };
    },
    onError: (error, variables, context) => {
      // Rollback on error
      if (context?.previousProjects) {
        queryClient.setQueryData(['projects'], context.previousProjects);
      }
      if (context?.previousTasks) {
        queryClient.setQueryData(['tasks-list'], context.previousTasks);
      }
      
      console.error('Error resetting task time:', error);
      toast({
        title: 'Error',
        description: 'Failed to reset task time. Please try again.',
        variant: 'destructive',
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      queryClient.invalidateQueries({ queryKey: ['tasks-list'] });
      toast({
        title: 'Task time reset',
        description: 'All logged time for this task has been cleared.',
      });
    },
  });
}