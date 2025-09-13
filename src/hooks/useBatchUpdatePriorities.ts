import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { calculatePriorityFromDueDate } from '@/lib/priorityUtils';

export function useBatchUpdatePriorities() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: async ({ silent = false }: { silent?: boolean } = {}) => {
      // Get all tasks with due dates
      const { data: tasks, error: fetchError } = await supabase
        .from('checklist_items')
        .select('id, title, due_date, priority')
        .not('due_date', 'is', null);
      
      if (fetchError) throw fetchError;
      
      // Group tasks by target priority to avoid upsert RLS issues
      const priorityGroups: Record<string, string[]> = {
        high: [],
        medium: [],
        low: []
      };
      
      for (const task of tasks || []) {
        const calculatedPriority = calculatePriorityFromDueDate(task.due_date);
        
        // Only update if calculated priority is different from current
        if (calculatedPriority && calculatedPriority !== task.priority) {
          priorityGroups[calculatedPriority].push(task.id);
          console.log(`Updating "${task.title}": ${task.priority} → ${calculatedPriority} (due: ${task.due_date})`);
        }
      }
      
      let totalUpdatedCount = 0;
      
      // Perform bulk updates by priority (avoids RLS violations from upsert)
      for (const [priority, taskIds] of Object.entries(priorityGroups)) {
        if (taskIds.length === 0) continue;
        
        const { data, error: updateError } = await supabase
          .from('checklist_items')
          .update({ priority: priority as 'high' | 'medium' | 'low' })
          .in('id', taskIds)
          .select('id');
        
        if (updateError) throw updateError;
        
        // Count actual updates (RLS may filter some out)
        totalUpdatedCount += data?.length || 0;
      }
      
      return { updatedCount: totalUpdatedCount };
    },
    onSuccess: ({ updatedCount }, { silent = false }) => {
      // Let useRealtimeSync handle cache updates instead of broad invalidation
      console.log(`Priority batch update completed: ${updatedCount} tasks updated`);
      
      if (!silent) {
        if (updatedCount > 0) {
          toast({ 
            title: `Updated ${updatedCount} task priorities`,
            description: 'Task priorities have been automatically updated based on due dates'
          });
        } else {
          toast({ 
            title: 'All priorities are up to date',
            description: 'No tasks needed priority updates'
          });
        }
      }
    },
    onError: (error, { silent = false }) => {
      console.error('Priority batch update failed:', error);
      if (!silent) {
        toast({ 
          title: 'Failed to update priorities', 
          description: error.message,
          variant: 'destructive' 
        });
      }
    }
  });
}