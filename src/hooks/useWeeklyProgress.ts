import { useGuardedQuery } from '@/lib/guardedQuery';
import { supabase } from '@/integrations/supabase/client';
import { getLocalDayRangeUtc } from '@/lib/utils';
import { useUserPreferences } from './useUserPreferences';

export function useWeeklyProgress() {
  const { preferences } = useUserPreferences();
  
  // Get current week's date range (Monday to Sunday)
  const getWeekRange = () => {
    const now = new Date();
    const dayOfWeek = now.getDay(); // 0 = Sunday, 1 = Monday, etc.
    const diff = now.getDate() - dayOfWeek + (dayOfWeek === 0 ? -6 : 1); // Adjust when day is Sunday
    
    const startOfWeek = new Date(now.getFullYear(), now.getMonth(), diff);
    startOfWeek.setHours(0, 0, 0, 0);
    
    const endOfWeek = new Date(startOfWeek);
    endOfWeek.setDate(startOfWeek.getDate() + 6);
    endOfWeek.setHours(23, 59, 59, 999);
    
    return { startOfWeek, endOfWeek };
  };

  const { data: weeklyMinutes = 0, loading, error } = useGuardedQuery(
    async () => {
      const { startOfWeek, endOfWeek } = getWeekRange();
      
      const { data, error } = await supabase
        .from('focus_sessions')
        .select('duration_minutes')
        .eq('kind', 'work')
        .not('ended_at', 'is', null)
        .gte('started_at', startOfWeek.toISOString())
        .lte('started_at', endOfWeek.toISOString());

      if (error) throw error;

      return data.reduce((total, session) => total + (session.duration_minutes || 0), 0);
    },
    { deps: ['weekly-progress'] }
  );

  const goalMinutes = preferences.weeklyFocusGoal;
  const progressPercentage = goalMinutes > 0 ? Math.min((weeklyMinutes / goalMinutes) * 100, 100) : 0;

  return {
    weeklyMinutes,
    goalMinutes,
    progressPercentage: Math.round(progressPercentage),
    loading,
    error,
    isGoalMet: weeklyMinutes >= goalMinutes
  };
}