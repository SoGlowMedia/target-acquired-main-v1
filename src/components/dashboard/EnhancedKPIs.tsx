import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Clock, Target, TrendingUp, TrendingDown, Minus, Zap, Calendar, Award } from 'lucide-react';
import { useGuardedQuery } from '@/lib/guardedQuery';
import { supabase } from '@/integrations/supabase/client';
import { useEffect } from 'react';
import { getLocalDayRangeUtc } from '@/lib/utils';

function minutesToHours(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hours === 0) return `${mins}m`;
  if (mins === 0) return `${hours}h`;
  return `${hours}h ${mins}m`;
}

export function EnhancedKPIs() {
  const { data: stats, isLoading, refetch } = useGuardedQuery(async () => {
    // Get date ranges using consistent local day boundaries
    const now = new Date();
    const today = getLocalDayRangeUtc(now);
    const yesterday = getLocalDayRangeUtc(new Date(now.getTime() - 24 * 60 * 60 * 1000));
    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    
    // Today's sessions and minutes (using consistent local boundaries)
    const { data: todaySessionsData } = await supabase
      .from('focus_sessions')
      .select('id, duration_minutes')
      .eq('kind', 'work')
      .not('ended_at', 'is', null)
      .gte('started_at', today.start)
      .lt('started_at', today.end);
    
    // Yesterday's stats for comparison
    const { data: yesterdayData } = await supabase
      .from('focus_sessions')
      .select('duration_minutes')
      .eq('kind', 'work')
      .not('ended_at', 'is', null)
      .gte('started_at', yesterday.start)
      .lt('started_at', yesterday.end);
    
    // This week's stats
    const { data: weekData } = await supabase
      .from('focus_sessions')
      .select('duration_minutes')
      .eq('kind', 'work')
      .not('ended_at', 'is', null)
      .gte('started_at', weekAgo.toISOString());
    
    // Calculate all values from session data for consistency
    const todayMinutes = todaySessionsData?.reduce((sum, session) => sum + (session.duration_minutes || 0), 0) || 0;
    const yesterdayMinutes = yesterdayData?.reduce((sum, session) => sum + (session.duration_minutes || 0), 0) || 0;
    const weekMinutes = weekData?.reduce((sum, session) => sum + (session.duration_minutes || 0), 0) || 0;
    const todaySessionCount = todaySessionsData?.length || 0;
    const weekSessionCount = weekData?.length || 0;
    
    // Calculate trends
    const focusTrend = yesterdayMinutes === 0 ? 'neutral' : 
      todayMinutes > yesterdayMinutes ? 'up' : 
      todayMinutes < yesterdayMinutes ? 'down' : 'neutral';
    
    const focusChange = yesterdayMinutes === 0 ? 0 : 
      Math.round(((todayMinutes - yesterdayMinutes) / yesterdayMinutes) * 100);
    
    return {
      todayMinutes,
      todaySessionCount,
      weekMinutes,
      weekSessionCount,
      focusTrend,
      focusChange: Math.abs(focusChange),
      lastUpdated: new Date().toISOString()
    };
  }, {
    // Auto-refresh every 30 seconds
    refetchInterval: 30000,
    refetchOnWindowFocus: true,
    deps: ['enhanced-kpis']
  });

  // Set up real-time updates for focus sessions - MOVED BEFORE CONDITIONAL RETURN
  useEffect(() => {
    const channel = supabase
      .channel('focus-sessions-updates')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'focus_sessions'
        },
        () => {
          console.log('Focus session updated, refreshing KPIs...');
          refetch();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [refetch]);

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {[1, 2, 3].map((i) => (
          <Card key={i} className="border-primary/20 card-hover shadow-elegant">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
              <CardTitle className="text-sm font-medium">
                <div className="h-4 bg-gradient-subtle rounded-lg w-32 animate-pulse"></div>
              </CardTitle>
              <div className="h-5 w-5 bg-gradient-subtle rounded-full animate-pulse"></div>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                <div className="h-10 bg-gradient-subtle rounded-lg w-20 animate-pulse"></div>
                <div className="h-4 bg-gradient-subtle rounded-lg w-24 animate-pulse"></div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  const TrendIcon = stats?.focusTrend === 'up' ? TrendingUp : 
                   stats?.focusTrend === 'down' ? TrendingDown : Minus;
  const trendColor = stats?.focusTrend === 'up' ? 'text-success' : 
                    stats?.focusTrend === 'down' ? 'text-destructive' : 'text-muted-foreground';

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
      {/* Today's Focus Time */}
      <Card className="border-primary/20 card-hover shadow-elegant bg-gradient-subtle">
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
          <CardTitle className="text-sm font-semibold text-foreground">Today's Focus</CardTitle>
          <div className="p-2 rounded-full bg-primary/10">
            <Clock className="h-5 w-5 text-primary" />
          </div>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            <div className="text-3xl font-bold bg-gradient-primary bg-clip-text text-transparent">
              {minutesToHours(stats?.todayMinutes || 0)}
            </div>
            <div className="flex items-center gap-2">
              <div className={`p-1 rounded-full ${
                stats?.focusTrend === 'up' ? 'bg-success/10' : 
                stats?.focusTrend === 'down' ? 'bg-destructive/10' : 'bg-muted'
              }`}>
                <TrendIcon className={`h-3 w-3 ${trendColor}`} />
              </div>
              <p className={`text-xs font-medium ${trendColor}`}>
                {stats?.focusChange !== null ? `${stats?.focusChange || 0}% vs yesterday` : 'First day tracking'}
              </p>
            </div>
            <div className="h-2 bg-muted rounded-full overflow-hidden">
              <div 
                className="h-full bg-gradient-primary rounded-full transition-all duration-1000 ease-out"
                style={{ width: `${Math.min(((stats?.todayMinutes || 0) / 480) * 100, 100)}%` }}
              ></div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Today's Sessions */}
      <Card className="border-primary/20 card-hover shadow-elegant bg-gradient-subtle">
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
          <CardTitle className="text-sm font-semibold text-foreground">Sessions Today</CardTitle>
          <div className="p-2 rounded-full bg-accent/10">
            <Zap className="h-5 w-5 text-accent" />
          </div>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            <div className="text-3xl font-bold bg-gradient-accent bg-clip-text text-transparent">
              {stats?.todaySessionCount || 0}
            </div>
            <p className="text-sm text-muted-foreground font-medium">
              Focus sessions completed
            </p>
            <div className="flex gap-1">
              {[...Array(8)].map((_, i) => (
                <div
                  key={i}
                  className={`h-2 w-3 rounded-sm transition-all duration-300 ${
                    i < (stats?.todaySessionCount || 0) ? 'bg-gradient-accent' : 'bg-muted'
                  }`}
                ></div>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Weekly Progress */}
      <Card className="border-primary/20 card-hover shadow-elegant bg-gradient-subtle">
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
          <CardTitle className="text-sm font-semibold text-foreground">This Week</CardTitle>
          <div className="p-2 rounded-full bg-info/10">
            <Award className="h-5 w-5 text-info" />
          </div>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            <div className="text-3xl font-bold text-foreground">
              {minutesToHours(stats?.weekMinutes || 0)}
            </div>
            <div className="flex items-center justify-between">
              <p className="text-sm text-muted-foreground font-medium">
                Total focus time
              </p>
              <Badge variant="secondary" className="bg-info/10 text-info border-info/20">
                <Calendar className="h-3 w-3 mr-1" />
                {stats?.weekSessionCount || 0} sessions
              </Badge>
            </div>
            <div className="grid grid-cols-7 gap-1">
              {[...Array(7)].map((_, i) => (
                <div
                  key={i}
                  className={`h-8 rounded-sm transition-all duration-300 ${
                    i <= new Date().getDay() ? 'bg-gradient-brand opacity-70' : 'bg-muted'
                  }`}
                ></div>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}