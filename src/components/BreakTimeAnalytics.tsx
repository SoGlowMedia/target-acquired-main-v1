import { useGuardedQuery } from '@/lib/guardedQuery';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { minutesToHours } from '@/lib/utils';
import { Coffee, Timer, Calendar, TrendingDown, Download } from 'lucide-react';
import { EmptyState } from '@/components/ui/empty-state';
import { useMemo } from 'react';

interface BreakSession {
  id: string;
  started_at: string;
  ended_at: string | null;
  duration_minutes: number;
  project_title: string | null;
  project_color: string | null;
}

interface BreakAnalytics {
  totalBreakTime: number;
  totalBreakSessions: number;
  avgBreakDuration: number;
  recentBreaks: BreakSession[];
  breaksByProject: { project: string; color: string; minutes: number; sessions: number }[];
}

interface BreakTimeAnalyticsProps {
  dateRange?: { from: string; to: string };
  projectIds?: string[];
}

export function BreakTimeAnalytics({ dateRange, projectIds = [] }: BreakTimeAnalyticsProps = {}) {
  // Get focus session data for comparison
  const { data: focusData } = useGuardedQuery(async () => {
    if (projectIds.length > 0) {
      // When filtering by projects, use inner joins
      let query = supabase
        .from('focus_sessions')
        .select(`
          duration_minutes,
          checklist_items!inner(
            milestones!inner(
              projects!inner(id)
            )
          )
        `)
        .eq('kind', 'work')
        .not('ended_at', 'is', null)
        .in('checklist_items.milestones.projects.id', projectIds);

      if (dateRange) {
        query = query
          .gte('started_at', dateRange.from)
          .lte('started_at', dateRange.to);
      }

      const { data, error } = await query;
      if (error) throw error;
      return data || [];
    } else {
      // When not filtering by projects, use simple query
      let query = supabase
        .from('focus_sessions')
        .select('duration_minutes')
        .eq('kind', 'work')
        .not('ended_at', 'is', null);

      if (dateRange) {
        query = query
          .gte('started_at', dateRange.from)
          .lte('started_at', dateRange.to);
      }

      const { data, error } = await query;
      if (error) throw error;
      return data || [];
    }
  }, ['focus-sessions-for-breaks', dateRange, projectIds]);

  const { data: breakAnalytics, isLoading } = useGuardedQuery(async () => {
    // Build break sessions query with consistent filtering
    let query = supabase
      .from('focus_sessions')
      .select(`
        id,
        started_at,
        ended_at,
        duration_minutes,
        project_id,
        projects(title, color)
      `)
      .eq('kind', 'break')
      .not('ended_at', 'is', null)
      .order('started_at', { ascending: false });

    // Apply date range filter if provided
    if (dateRange) {
      query = query
        .gte('started_at', dateRange.from)
        .lte('started_at', dateRange.to);
    }

    // Apply project filter if specified
    if (projectIds.length > 0) {
      query = query.in('project_id', projectIds);
    }

    const { data: sessions, error } = await query;

    if (error) throw error;

    if (!sessions || sessions.length === 0) {
      return {
        totalBreakTime: 0,
        totalBreakSessions: 0,
        avgBreakDuration: 0,
        recentBreaks: [],
        breaksByProject: []
      };
    }

    // Sessions are already filtered by the query above
    let filteredSessions = sessions;

    const totalBreakTime = filteredSessions.reduce((sum, s) => sum + (s.duration_minutes || 0), 0);
    const totalBreakSessions = filteredSessions.length;
    const avgBreakDuration = totalBreakTime / totalBreakSessions;

    // Format recent breaks
    const recentBreaks: BreakSession[] = filteredSessions.slice(0, 10).map(s => ({
      id: s.id,
      started_at: s.started_at,
      ended_at: s.ended_at,
      duration_minutes: s.duration_minutes || 0,
      project_title: s.projects?.title || 'Unknown Project',
      project_color: s.projects?.color || '#6e56cf'
    }));

    // Group by project
    const projectMap = new Map<string, { color: string; minutes: number; sessions: number }>();
    
    filteredSessions.forEach(session => {
      const projectKey = session.projects?.title || 'Unknown Project';
      const existing = projectMap.get(projectKey) || { 
        color: session.projects?.color || '#6e56cf', 
        minutes: 0, 
        sessions: 0 
      };
      
      existing.minutes += session.duration_minutes || 0;
      existing.sessions += 1;
      projectMap.set(projectKey, existing);
    });

    const breaksByProject = Array.from(projectMap.entries())
      .map(([project, data]) => ({ project, ...data }))
      .sort((a, b) => b.minutes - a.minutes);

    const analytics: BreakAnalytics = {
      totalBreakTime,
      totalBreakSessions,
      avgBreakDuration,
      recentBreaks,
      breaksByProject
    };

    return analytics;
  }, ['break-analytics', dateRange, projectIds]);

  // Calculate break to focus ratio
  const breakToFocusRatio = useMemo(() => {
    if (!breakAnalytics || !focusData) return null;
    
    const totalFocusMinutes = focusData.reduce((sum, session) => sum + (session.duration_minutes || 0), 0);
    
    if (totalFocusMinutes === 0) return null;
    
    const ratio = (breakAnalytics.totalBreakTime / totalFocusMinutes) * 100;
    return {
      percentage: ratio,
      label: ratio < 15 ? 'Low' : ratio < 25 ? 'Balanced' : 'High',
      color: ratio < 15 ? 'warning' : ratio < 25 ? 'success' : 'destructive'
    };
  }, [breakAnalytics, focusData]);

  const formatHours = (minutes: number) => {
    return `${minutesToHours(minutes)}h`;
  };

  const formatDuration = (minutes: number) => {
    const hours = Math.floor(minutes / 60);
    const mins = Math.round(minutes % 60);
    if (hours > 0) {
      return `${hours}h ${mins}m`;
    }
    return `${mins}m`;
  };

  const formatDateTime = (dateStr: string) => {
    return new Date(dateStr).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Coffee className="h-5 w-5" />
            Break Time Analytics
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-8 text-muted-foreground">
            <div className="animate-pulse space-y-4">
              <div className="h-4 bg-muted rounded w-1/2 mx-auto" />
              <div className="h-8 bg-muted rounded w-1/3 mx-auto" />
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!breakAnalytics || breakAnalytics.totalBreakSessions === 0) {
    return (
      <EmptyState
        icon={Coffee}
        title="No break sessions"
        description={projectIds.length > 0 
          ? "No break sessions found for the selected projects and time range."
          : "No break sessions recorded in the selected time range."
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Break Time</CardTitle>
            <Timer className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatHours(breakAnalytics.totalBreakTime)}</div>
            <p className="text-xs text-muted-foreground">
              {breakAnalytics.totalBreakSessions} sessions
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Average Break</CardTitle>
            <Coffee className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatDuration(breakAnalytics.avgBreakDuration)}</div>
            <p className="text-xs text-muted-foreground">
              Per session
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Break Sessions</CardTitle>
            <Calendar className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{breakAnalytics.totalBreakSessions}</div>
            <p className="text-xs text-muted-foreground">
              Total sessions
            </p>
          </CardContent>
        </Card>

        {breakToFocusRatio && (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Break/Focus Ratio</CardTitle>
              <TrendingDown className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-2">
                <div className="text-2xl font-bold">
                  {breakToFocusRatio.percentage.toFixed(1)}%
                </div>
                <Badge 
                  variant={breakToFocusRatio.color === 'success' ? 'default' : 'secondary'}
                  className="text-xs"
                >
                  {breakToFocusRatio.label}
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                Break vs focus time
              </p>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Breaks by Project */}
      {breakAnalytics.breaksByProject.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Break Time by Project</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {breakAnalytics.breaksByProject.map(({ project, color, minutes, sessions }) => (
                <div key={project} className="flex items-center justify-between p-3 border rounded-lg transition-smooth hover:bg-muted/50">
                  <div className="flex items-center gap-3">
                    <div 
                      className="w-3 h-3 rounded-full" 
                      style={{ backgroundColor: color }}
                    />
                    <span className="font-medium">{project}</span>
                  </div>
                  <div className="flex items-center gap-3 text-sm text-muted-foreground">
                    <Badge variant="outline">{sessions} sessions</Badge>
                    <span className="font-mono">{formatHours(minutes)}</span>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Recent Breaks */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="text-lg">Recent Break Sessions</CardTitle>
            <Button variant="outline" size="sm" className="gap-2">
              <Download className="h-4 w-4" />
              Export
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="sticky top-0 bg-background z-10">
                <TableRow>
                  <TableHead>Started</TableHead>
                  <TableHead className="text-right">Duration</TableHead>
                  <TableHead>Project</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {breakAnalytics.recentBreaks.map((breakSession) => (
                  <TableRow key={breakSession.id}>
                    <TableCell className="font-mono text-sm">
                      {formatDateTime(breakSession.started_at)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Badge variant="secondary" className="font-mono">
                        {formatDuration(breakSession.duration_minutes)}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <div 
                          className="w-3 h-3 rounded-full" 
                          style={{ backgroundColor: breakSession.project_color || '#6e56cf' }}
                        />
                        {breakSession.project_title}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}