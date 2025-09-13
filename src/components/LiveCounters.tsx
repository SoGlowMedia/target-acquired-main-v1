import { useEffect, useState } from 'react';
import { Target, PlayCircle } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { supabase } from '@/integrations/supabase/client';
import { minutesToHours, getLocalDayRangeUtc } from '@/lib/utils';

export function LiveCounters() {
  const [todayMinutes, setTodayMinutes] = useState(0);
  const [sessionCount, setSessionCount] = useState(0);

  const refreshCounters = async () => {
    try {
      // Use consistent local day boundaries for both minutes and sessions
      const today = getLocalDayRangeUtc();
      
      const { data: sessions } = await supabase
        .from('focus_sessions')
        .select('id, duration_minutes')
        .eq('kind', 'work')
        .not('ended_at', 'is', null)
        .gte('started_at', today.start)
        .lt('started_at', today.end);
      
      // Calculate both minutes and count from the same data source
      const minutes = sessions?.reduce((sum, session) => sum + (session.duration_minutes || 0), 0) || 0;
      const count = sessions?.length || 0;
      
      setTodayMinutes(minutes);
      setSessionCount(count);
    } catch (error) {
      console.error('Failed to refresh counters:', error);
    }
  };

  useEffect(() => {
    refreshCounters();

    // Subscribe to realtime updates on focus_sessions
    const channel = supabase
      .channel('focus_sessions_changes')
      .on(
        'postgres_changes',
        {
          event: '*', // Listen to all events (INSERT, UPDATE, DELETE)
          schema: 'public',
          table: 'focus_sessions'
        },
        (payload) => {
          console.log('Focus session changed:', payload);
          refreshCounters();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Today's Focus</CardTitle>
          <Target className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">
            {minutesToHours(todayMinutes)}h
          </div>
          <p className="text-xs text-muted-foreground">
            {todayMinutes} minutes total
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Sessions Today</CardTitle>
          <PlayCircle className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">{sessionCount}</div>
          <p className="text-xs text-muted-foreground">
            Completed sessions
          </p>
        </CardContent>
      </Card>
    </div>
  );
}