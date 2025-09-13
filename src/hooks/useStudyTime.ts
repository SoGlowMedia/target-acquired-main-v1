import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export interface StudyTimeRollup {
  study_set_id: string;
  study_set_title: string;
  project_id: string | null;
  project_title: string | null;
  milestone_id: string | null;
  milestone_title: string | null;
  total_minutes: number;
  session_count: number;
  avg_session_minutes: number;
  last_studied_at: string | null;
}

export const useStudyTimeRollups = (dateRange?: { from: Date; to: Date }) => {
  const fromDate = dateRange?.from || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const toDate = dateRange?.to || new Date();

  const { data, isLoading, error } = useQuery({
    queryKey: ['study-time-rollups', fromDate.toISOString().split('T')[0], toDate.toISOString().split('T')[0]],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_study_time_rollups', {
        p_user_id: (await supabase.auth.getUser()).data.user?.id,
        p_date_from: fromDate.toISOString().split('T')[0],
        p_date_to: toDate.toISOString().split('T')[0]
      });

      if (error) throw error;
      return data as StudyTimeRollup[];
    },
  });

  const studyTimeData = data || [];
  const totalStudyMinutes = studyTimeData.reduce((sum, item) => sum + item.total_minutes, 0);
  const totalSessions = studyTimeData.reduce((sum, item) => sum + item.session_count, 0);

  return {
    studyTimeData,
    isLoading,
    error,
    totalStudyMinutes,
    totalSessions,
  };
};

export const useStudySetSummary = (studySetId: string) => {
  const { data, isLoading } = useQuery({
    queryKey: ['study-set-summary', studySetId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('focus_sessions')
        .select('duration_minutes')
        .eq('study_set_id', studySetId)
        .eq('kind', 'study')
        .not('ended_at', 'is', null);

      if (error) throw error;

      const totalMinutes = data.reduce((sum, session) => sum + (session.duration_minutes || 0), 0);
      const sessionCount = data.length;

      return {
        totalMinutes,
        sessionCount,
        avgMinutes: sessionCount > 0 ? Math.round(totalMinutes / sessionCount) : 0,
      };
    },
    enabled: !!studySetId,
  });

  return {
    summary: data || { totalMinutes: 0, sessionCount: 0, avgMinutes: 0 },
    isLoading,
  };
};