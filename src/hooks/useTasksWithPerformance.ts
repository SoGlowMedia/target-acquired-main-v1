import { useGuardedQuery } from '@/lib/guardedQuery';
import { supabase } from '@/integrations/supabase/client';
import { calculatePerformanceMetrics, type PerformanceMetrics } from '@/lib/performanceUtils';
import { getEffectiveDueDate } from '@/lib/dateHierarchy';

export type TaskRowWithPerformance = {
  checklist_id: string;
  task_title: string | null;
  status: string | null;
  est_minutes: number | null;
  milestone_id: string | null;
  milestone_title: string | null;
  milestone_color: string | null;
  milestone_due_date: string | null;
  project_id: string | null;
  project_title: string | null;
  project_color: string | null;
  priority: 'low' | 'medium' | 'high' | null;
  actual_minutes: number;
  session_count: number;
  first_session_date: string | null;
  performance: PerformanceMetrics;
  effective_due_date: string | null;
};

export function useTasksWithPerformance() {
  return useGuardedQuery(async () => {
    // First get all tasks
    const { data: tasks, error: tasksError } = await supabase
      .from('checklist_items')
      .select(`
        id,
        title,
        status,
        est_minutes,
        start_date,
        due_date,
        completed_at,
        priority,
        milestone_id,
        milestones!inner(
          id,
          title,
          color,
          start_date,
          due_date,
          projects!inner(
            id,
            title,
            color,
            start_date,
            due_date
          )
        )
      `)
      .order('title', { foreignTable: 'milestones.projects', ascending: true })
      .order('title', { foreignTable: 'milestones', ascending: true });
    
    if (tasksError) throw tasksError;

    // Get focus session data for all checklist items
    const { data: sessions, error: sessionsError } = await supabase
      .from('focus_sessions')
      .select(`
        checklist_item_id,
        duration_minutes,
        started_at
      `)
      .eq('kind', 'work')
      .not('ended_at', 'is', null);

    if (sessionsError) throw sessionsError;

    // Group sessions by checklist_id
    const sessionsByChecklist = new Map<string, { 
      actual_minutes: number; 
      session_count: number; 
      first_session_date: string | null; 
    }>();

    sessions?.forEach(session => {
      const checklistId = session.checklist_item_id;
      if (!checklistId) return;

      const existing = sessionsByChecklist.get(checklistId) || {
        actual_minutes: 0,
        session_count: 0,
        first_session_date: null
      };

      existing.actual_minutes += session.duration_minutes || 0;
      existing.session_count += 1;
      
      // Track first session date
      if (!existing.first_session_date || session.started_at < existing.first_session_date) {
        existing.first_session_date = session.started_at;
      }

      sessionsByChecklist.set(checklistId, existing);
    });

    // Transform and enhance tasks with performance data
    const tasksWithPerformance: TaskRowWithPerformance[] = (tasks || []).map(item => {
      const sessionData = sessionsByChecklist.get(item.id) || {
        actual_minutes: 0,
        session_count: 0,
        first_session_date: null
      };

      const performance = calculatePerformanceMetrics(
        sessionData.actual_minutes,
        item.est_minutes,
        item.due_date,
        item.milestones?.due_date || null,
        item.milestones?.projects?.due_date || null,
        sessionData.first_session_date,
        (item.completed_at || item.status === 'done') ? 'done' : item.status as 'todo' | 'doing' | 'done',
        item.start_date,
        item.milestones?.start_date || null,
        item.milestones?.projects?.start_date || null
      );

      const effectiveDueDate = getEffectiveDueDate(
        item.due_date,
        item.milestones?.due_date || null,
        item.milestones?.projects?.due_date || null
      );

      return {
        checklist_id: item.id,
        task_title: item.title,
        status: item.status,
        est_minutes: item.est_minutes,
        milestone_id: item.milestone_id,
        milestone_title: item.milestones?.title || null,
        milestone_color: item.milestones?.color || null,
        milestone_due_date: item.milestones?.due_date || null,
        project_id: item.milestones?.projects?.id || null,
        project_title: item.milestones?.projects?.title || null,
        project_color: item.milestones?.projects?.color || null,
        priority: item.priority || 'medium',
        actual_minutes: sessionData.actual_minutes,
        session_count: sessionData.session_count,
        first_session_date: sessionData.first_session_date,
        performance,
        effective_due_date: effectiveDueDate
      };
    });
    
    return tasksWithPerformance;
  }, ['tasks-with-performance']);
}