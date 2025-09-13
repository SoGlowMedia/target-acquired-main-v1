import { Clock, Target, TrendingUp, Calendar } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useGuardedQuery } from '@/lib/guardedQuery';
import { supabase } from '@/integrations/supabase/client';
import { useMemo } from 'react';

interface KPIData {
  totalFocusTime: number;
  totalSessions: number;
  averageSessionLength: number;
  completedTasks: number;
  totalTasks: number;
  onTimeCompletion: number;
  productivity: number;
  previousPeriodFocusTime: number;
}

interface AnalyticsKPIsProps {
  projectIds: string[];
  sqlDateRange: { from: string; to: string };
}

export function AnalyticsKPIs({ projectIds, sqlDateRange }: AnalyticsKPIsProps) {
  
  const { data: kpiData, isLoading } = useGuardedQuery(async (): Promise<KPIData> => {
    // Get focus sessions for current period
    let sessionsQuery = supabase
      .from('focus_sessions')
      .select('duration_minutes, started_at, checklist_item_id, project_id')
      .gte('started_at', sqlDateRange.from)
      .lte('started_at', sqlDateRange.to);
    
    if (projectIds.length > 0) {
      sessionsQuery = sessionsQuery.in('project_id', projectIds);
    }
    
    const { data: sessions, error: sessionsError } = await sessionsQuery;
    if (sessionsError) throw sessionsError;

    // Get tasks for current period
    let tasksQuery = supabase
      .from('checklist_items')
      .select(`
        id,
        status,
        est_minutes,
        milestones!inner(
          due_date,
          projects!inner(id)
        )
      `);
    
    if (projectIds.length > 0) {
      tasksQuery = tasksQuery.in('milestones.projects.id', projectIds);
    }
    
    const { data: tasks, error: tasksError } = await tasksQuery;
    if (tasksError) throw tasksError;

    // Calculate previous period for comparison
    const periodDuration = new Date(sqlDateRange.to).getTime() - new Date(sqlDateRange.from).getTime();
    const previousFrom = new Date(new Date(sqlDateRange.from).getTime() - periodDuration);
    const previousTo = new Date(sqlDateRange.from);

    // Get previous period sessions with same filtering logic
    let previousSessionsQuery = supabase
      .from('focus_sessions')
      .select('duration_minutes, project_id')
      .gte('started_at', previousFrom.toISOString())
      .lte('started_at', previousTo.toISOString());
    
    if (projectIds.length > 0) {
      previousSessionsQuery = previousSessionsQuery.in('project_id', projectIds);
    }
    
    const { data: previousSessions } = await previousSessionsQuery;

    // Calculate metrics
    const totalFocusTime = sessions?.reduce((sum, session) => sum + (session.duration_minutes || 0), 0) || 0;
    const totalSessions = sessions?.length || 0;
    const averageSessionLength = totalSessions > 0 ? totalFocusTime / totalSessions : 0;
    
    const completedTasks = tasks?.filter(task => task.status === 'done').length || 0;
    const totalTasks = tasks?.length || 0;
    
    // Calculate on-time completion (simplified - tasks completed before milestone due date)
    const onTimeCompleted = tasks?.filter(task => {
      if (task.status !== 'done') return false;
      // This is a simplified calculation - in reality you'd want completion date
      return true; // Assume all completed tasks are on time for now
    }).length || 0;
    
    const onTimeCompletion = completedTasks > 0 ? (onTimeCompleted / completedTasks) * 100 : 0;
    
    // Calculate productivity score (completed tasks vs estimated time)
    const productivity = totalTasks > 0 ? (completedTasks / totalTasks) * 100 : 0;
    
    const previousPeriodFocusTime = previousSessions?.reduce((sum, session) => sum + (session.duration_minutes || 0), 0) || 0;

    return {
      totalFocusTime,
      totalSessions,
      averageSessionLength,
      completedTasks,
      totalTasks,
      onTimeCompletion,
      productivity,
      previousPeriodFocusTime,
    };
  }, ['analytics-kpis', sqlDateRange.from, sqlDateRange.to, projectIds.slice().sort().join(',')]);

  const metrics = useMemo(() => {
    if (!kpiData) return [];
    
    const focusTimeChange = kpiData.previousPeriodFocusTime > 0 
      ? ((kpiData.totalFocusTime - kpiData.previousPeriodFocusTime) / kpiData.previousPeriodFocusTime) * 100
      : 0;
    
    const formatTime = (minutes: number) => {
      const hours = Math.floor(minutes / 60);
      const mins = minutes % 60;
      if (hours > 0) {
        return `${hours}h ${mins}m`;
      }
      return `${mins}m`;
    };

    return [
      {
        title: 'Total Focus Time',
        value: formatTime(kpiData.totalFocusTime),
        change: focusTimeChange,
        icon: Clock,
        description: `${kpiData.totalSessions} sessions`
      },
      {
        title: 'Average Session',
        value: formatTime(Math.round(kpiData.averageSessionLength)),
        icon: Target,
        description: 'Per focus session'
      },
      {
        title: 'Task Completion',
        value: `${kpiData.completedTasks}/${kpiData.totalTasks}`,
        percentage: kpiData.totalTasks > 0 ? (kpiData.completedTasks / kpiData.totalTasks) * 100 : 0,
        icon: TrendingUp,
        description: 'Tasks completed'
      },
      {
        title: 'Productivity Score',
        value: `${Math.round(kpiData.productivity)}%`,
        percentage: kpiData.productivity,
        icon: Calendar,
        description: 'Based on completion rate'
      }
    ];
  }, [kpiData]);

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {[...Array(4)].map((_, i) => (
          <Card key={i} className="animate-pulse">
            <CardHeader className="pb-2">
              <div className="h-4 bg-muted rounded w-3/4" />
            </CardHeader>
            <CardContent>
              <div className="h-8 bg-muted rounded w-1/2 mb-2" />
              <div className="h-3 bg-muted rounded w-full" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
      {metrics.map((metric, index) => {
        const Icon = metric.icon;
        return (
          <Card key={index} className="hover:shadow-md transition-shadow">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                {metric.title}
              </CardTitle>
              <Icon className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-2 mb-1">
                <div className="text-2xl font-bold">{metric.value}</div>
                {'change' in metric && metric.change !== undefined && (
                  <Badge 
                    variant={metric.change >= 0 ? 'default' : 'destructive'}
                    className="text-xs"
                  >
                    {metric.change >= 0 ? '+' : ''}{metric.change.toFixed(1)}%
                  </Badge>
                )}
                {'percentage' in metric && metric.percentage !== undefined && (
                  <Badge 
                    variant={metric.percentage >= 75 ? 'default' : metric.percentage >= 50 ? 'secondary' : 'destructive'}
                    className="text-xs"
                  >
                    {metric.percentage.toFixed(0)}%
                  </Badge>
                )}
              </div>
              <p className="text-xs text-muted-foreground">{metric.description}</p>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}