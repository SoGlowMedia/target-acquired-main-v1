import { useGuardedQuery } from '@/lib/guardedQuery';
import { supabase } from '@/integrations/supabase/client';

export type Project = {
  id: string;
  title: string;
  color: string | null;
  start_date: string | null;
  due_date: string | null;
  order_index: number | null;
  workspace_id?: string | null;
  milestones: Milestone[];
};

export type Milestone = {
  id: string;
  project_id: string;
  title: string;
  color: string | null;
  start_date: string | null;
  due_date: string | null;
  order_index: number | null;
  checklist: ChecklistItem[];
};

export type ChecklistItem = {
  id: string;
  milestone_id: string;
  title: string;
  status: 'todo' | 'doing' | 'done';
  derived_status: 'todo' | 'doing' | 'done'; // Auto-calculated work status
  est_minutes: number | null;
  start_date: string | null;
  due_date: string | null;
  completed_at: string | null;
  order_index: number | null;
  actual_minutes: number;
  assignee_id: string | null;
  priority: 'low' | 'medium' | 'high' | null;
};

export function useProjectTree(workspaceId?: string | 'personal' | 'all-workspaces', workspaceType?: 'personal' | 'shared') {
  // Create a more specific cache key based on workspace context
  const cacheKey = workspaceId === 'personal' ? 'project-tree-personal' : 
    workspaceId === 'all-workspaces' ? `project-tree-all-workspaces-${workspaceType || 'all'}` : 
    `project-tree-workspace-${workspaceId}`;
  
  return useGuardedQuery(async () => {
    let query = supabase
      .from('projects')
      .select('*')
      .order('title');

    // Filter by workspace context
    if (workspaceId === 'personal') {
      query = query.is('workspace_id', null);
    } else if (workspaceId === 'all-workspaces') {
      // Get all workspace projects of the specified type
      if (workspaceType) {
        // First get workspaces of the specified type
        const { data: workspaces, error: workspaceError } = await supabase
          .from('workspace_members')
          .select(`
            workspace:workspaces!inner (
              id,
              workspace_type
            )
          `)
          .eq('workspace.workspace_type', workspaceType);
        
        if (workspaceError) throw workspaceError;
        
        const workspaceIds = workspaces.map(w => w.workspace.id);
        if (workspaceIds.length > 0) {
          query = query.in('workspace_id', workspaceIds);
        } else {
          // No workspaces of this type, return empty
          return [];
        }
      } else {
        query = query.not('workspace_id', 'is', null);
      }
    } else if (workspaceId) {
      query = query.eq('workspace_id', workspaceId);
    }
    
    // Fetch all user's projects
    const { data: projects, error: projectsError } = await query;
    
    if (projectsError) throw projectsError;
    
    if (!projects || projects.length === 0) return [];
    
    // Fetch all milestones for these projects
    const { data: milestones, error: milestonesError } = await supabase
      .from('milestones')
      .select('id, project_id, title, color, start_date, due_date, order_index')
      .in('project_id', projects.map(p => p.id))
      .order('order_index');
    
    if (milestonesError) throw milestonesError;
    
    // Fetch all checklist items for these milestones
    const milestoneIds = milestones?.map(m => m.id) || [];
    const { data: checklistItems, error: checklistError } = milestoneIds.length > 0 
      ? await supabase
          .from('checklist_items')
          .select('*')
          .in('milestone_id', milestoneIds)
          .order('order_index')
      : { data: [], error: null };
    
    if (checklistError) throw checklistError;
    
    // Get actual minutes for all checklist items
    const checklistIds = checklistItems?.map(c => c.id) || [];
    const { data: actualMinutes, error: actualError } = checklistIds.length > 0
      ? await supabase
          .from('focus_sessions')
          .select('checklist_item_id, duration_minutes')
          .in('checklist_item_id', checklistIds)
          .eq('kind', 'work')
          .not('ended_at', 'is', null)
      : { data: [], error: null };
    
    if (actualError) throw actualError;
    
    // Create a map of actual minutes by checklist item
    const actualMinutesMap = (actualMinutes || []).reduce((acc, session) => {
      const itemId = session.checklist_item_id;
      if (itemId) {
        acc[itemId] = (acc[itemId] || 0) + (session.duration_minutes || 0);
      }
      return acc;
    }, {} as Record<string, number>);
    
    // Build the nested structure
    const projectTree: Project[] = projects.map(project => ({
      id: project.id,
      title: project.title,
      color: project.color,
      start_date: project.start_date,
      due_date: project.due_date,
      order_index: (project as any).order_index || null,
      workspace_id: project.workspace_id,
      milestones: (milestones || [])
        .filter(m => m.project_id === project.id)
        .map(milestone => ({
          id: milestone.id,
          project_id: milestone.project_id,
          title: milestone.title,
          color: (milestone as any).color as string | null,
          start_date: milestone.start_date,
          due_date: milestone.due_date,
          order_index: milestone.order_index,
          checklist: (checklistItems || [])
            .filter(c => c.milestone_id === milestone.id)
            .map(item => {
              const actualMinutes = actualMinutesMap[item.id] || 0;
              
              // Calculate derived work status based on actual rules
              let derivedStatus: 'todo' | 'doing' | 'done';
              if (item.completed_at || item.status === 'done') {
                derivedStatus = 'done';
              } else if (actualMinutes > 0) {
                derivedStatus = 'doing';
              } else {
                derivedStatus = 'todo';
              }
              
              // Debug logging for priority
              console.log(`Task "${item.title}" - DB priority: ${item.priority}, due_date: ${item.due_date}`);
              
              return {
                id: item.id,
                milestone_id: item.milestone_id,
                title: item.title,
                status: (item.status as 'todo' | 'doing' | 'done') || 'todo',
                derived_status: derivedStatus,
                est_minutes: item.est_minutes,
                start_date: item.start_date,
                due_date: item.due_date,
                completed_at: item.completed_at,
                order_index: item.order_index,
                actual_minutes: actualMinutes,
                assignee_id: item.assignee_id,
                priority: item.priority || 'medium'
              };
            })
        }))
    }));
    
    return projectTree;
  }, [cacheKey]);
}