import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';

export function useUpdateTaskAssignment() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({ itemId, assigneeId }: { itemId: string; assigneeId: string | null }) => {
      const { error } = await supabase
        .from('checklist_items')
        .update({ assignee_id: assigneeId })
        .eq('id', itemId);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      toast({
        title: 'Task assignment updated',
        description: 'The task has been successfully assigned.',
      });
    },
    onError: (error) => {
      console.error('Error updating task assignment:', error);
      toast({
        title: 'Error',
        description: 'Failed to update task assignment. Please try again.',
        variant: 'destructive',
      });
    },
  });
}