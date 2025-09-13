// /lib/timerService.ts
import { supabase } from '@/integrations/supabase/client';

export async function startWorkSession(projectId:string, milestoneId:string|null, checklistId:string|null){
  // Validate that checklistId is provided for work sessions
  if (!checklistId) {
    throw new Error('Work sessions require a task to be selected');
  }
  
  const { data, error } = await supabase.rpc('start_session',{
    p_project: projectId, p_milestone: milestoneId, p_checklist: checklistId, p_kind: 'work'
  });
  if(error) throw error; return data as string;
}
export async function startBreakSession(projectId:string){
  const { data, error } = await supabase.rpc('start_session',{
    p_project: projectId, p_milestone: null, p_checklist: null, p_kind: 'break'
  });
  if(error) throw error; return data as string;
}
export async function endCurrentSession(){
  const { data, error } = await supabase.rpc('end_session');
  if(error) throw error; return data?.[0];
}
export async function getTodayMinutes(){ const {data,error}=await supabase.rpc('today_focus_minutes'); if(error) throw error; return data||0; }
export async function getCurrentSession(){
  const { data, error } = await supabase
    .from('focus_sessions')
    .select('*, projects(title,color), checklist_items(title,est_minutes)')
    .eq('user_id',(await supabase.auth.getUser()).data.user?.id)
    .is('ended_at',null)
    .maybeSingle();
  if(error) throw error; return data;
}

export async function logStudyTime(studySetId: string, projectId: string | null, milestoneId: string | null, minutes: number) {
  const { data: user } = await supabase.auth.getUser();
  if (!user.user) throw new Error('Not authenticated');

  const now = new Date();
  const startedAt = new Date(now.getTime() - minutes * 60 * 1000);

  const { data, error } = await supabase
    .from('focus_sessions')
    .insert({
      user_id: user.user.id,
      project_id: projectId,
      milestone_id: milestoneId,
      checklist_item_id: null,
      study_set_id: studySetId,
      kind: 'study',
      started_at: startedAt.toISOString(),
      ended_at: now.toISOString(),
      duration_minutes: minutes,
      source: 'manual'
    })
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function logManualWorkTime(projectId: string, milestoneId: string | null, checklistId: string, minutes: number) {
  const { data: user } = await supabase.auth.getUser();
  if (!user.user) throw new Error('Not authenticated');

  const now = new Date();
  const startedAt = new Date(now.getTime() - minutes * 60 * 1000);

  const { data, error } = await supabase
    .from('focus_sessions')
    .insert({
      user_id: user.user.id,
      project_id: projectId,
      milestone_id: milestoneId,
      checklist_item_id: checklistId,
      kind: 'work',
      started_at: startedAt.toISOString(),
      ended_at: now.toISOString(),
      duration_minutes: minutes,
      source: 'manual'
    })
    .select()
    .single();

  if (error) throw error;
  return data;
}

/**
 * Start a study session with a specific study set
 */
export async function startStudySession({
  projectId,
  milestoneId,
  studySetId,
}: {
  projectId: string;          // fallback target for analytics rollups
  milestoneId?: string | null;
  studySetId: string;
}) {
  // Guard: no concurrent session
  const { data: existing } = await supabase
    .from('focus_sessions')
    .select('id')
    .is('ended_at', null)
    .limit(1);

  if (existing?.length) {
    throw new Error('You already have a session running. Please end your current session first.');
  }

  // Use existing start_session RPC so all auditing is consistent
  const { data, error } = await supabase.rpc('start_session', {
    p_project: projectId,
    p_milestone: milestoneId ?? null,
    p_checklist: null,
    p_kind: 'study', // now allowed by the widened CHECK
  });

  if (error) throw error;

  // Attach the study_set_id to the newly created session
  const sessionId = (data as string) ?? null;
  if (sessionId) {
    const { error: upErr } = await supabase
      .from('focus_sessions')
      .update({ study_set_id: studySetId })
      .eq('id', sessionId);
    if (upErr) throw upErr;
  }

  return sessionId;
}