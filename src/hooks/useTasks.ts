import { useGuardedQuery } from '@/lib/guardedQuery';
import { supabase } from '@/integrations/supabase/client';

export type TaskRow = {
  checklist_id: string;
  task_title: string | null;
  status: string | null;
  est_minutes: number | null;
  milestone_id: string | null;
  milestone_title: string | null;
  milestone_due_date: string | null;
  project_id: string | null;
  project_title: string | null;
  project_color: string | null;
};

// Backward compatibility alias
export type Task = TaskRow;

export function useTasks(){
  return useGuardedQuery(async ()=>{
    const { data, error } = await supabase.rpc('get_tasks');
    
    if(error) throw error;
    
    // Data is already in the correct TaskRow format from the function
    return data as TaskRow[];
  },['tasks-list']);
}