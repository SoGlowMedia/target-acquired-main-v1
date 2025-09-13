import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ChartContainer, ChartTooltip } from '@/components/ui/chart';
import { useGuardedQuery } from '@/lib/guardedQuery';
import { supabase } from '@/integrations/supabase/client';
import { useAnalyticsFilters } from '@/hooks/useAnalyticsFilters';
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, PieChart, Pie, Cell, ScatterChart, Scatter, ReferenceLine } from 'recharts';
import { useMemo } from 'react';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { TrendingUp, Target, AlertCircle } from 'lucide-react';
import { calculatePerformanceMetrics, type PerformanceMetrics } from '@/lib/performanceUtils';
import { minutesToHours } from '@/lib/utils';

const STATUS_COLORS = {
  ahead: '#22c55e',
  'on-track': '#3b82f6', 
  'at-risk': '#f59e0b',
  overrun: '#ef4444',
  done: '#10b981',
  unknown: '#6b7280'
};

interface PerformanceData {
  project_id: string;
  project_title: string;
  project_color: string;
  actual_hours: number;
  estimated_hours: number;
  efficiency_ratio: number;
  milestones: {
    milestone_id: string;
    milestone_title: string;
    actual_hours: number;
    estimated_hours: number;
    tasks: {
      task_id: string;
      task_title: string;
      actual_hours: number;
      estimated_hours: number;
      performance: PerformanceMetrics;
    }[];
  }[];
}

export function AnalyticsPerformanceCharts() {
  const { filters, sqlDateRange } = useAnalyticsFilters();

  // Fetch performance data with the same structure as ProjectHoursTable
  const { data: performanceData, isLoading } = useGuardedQuery(async () => {
    // Build tasks query with project filter
    let tasksQuery = supabase
      .from('checklist_items')
      .select(`
        id,
        title,
        status,
        est_minutes,
        due_date,
        milestone_id,
        milestones!inner(
          id,
          title,
          due_date,
          projects!inner(
            id,
            title,
            color,
            due_date
          )
        )
      `)
      .order('title', { foreignTable: 'milestones.projects', ascending: true })
      .order('title', { foreignTable: 'milestones', ascending: true });

    // Apply project filter if specified
    if (filters.projectIds.length > 0) {
      tasksQuery = tasksQuery.in('milestones.projects.id', filters.projectIds);
    }
    
    const { data: allTasks, error: tasksError } = await tasksQuery;
    if (tasksError) throw tasksError;
    
    console.log('PerformanceCharts - allTasks:', allTasks?.length, allTasks?.slice(0, 3));

    // Build sessions query with date filter
    let sessionsQuery = supabase
      .from('focus_sessions')
      .select(`
        checklist_item_id,
        duration_minutes,
        started_at
      `)
      .eq('kind', 'work')
      .not('ended_at', 'is', null);

    // Apply date filter
    if (sqlDateRange) {
      sessionsQuery = sessionsQuery
        .gte('started_at', sqlDateRange.from)
        .lte('started_at', sqlDateRange.to);
    }

    const { data: sessions, error: sessionsError } = await sessionsQuery;
    if (sessionsError) throw sessionsError;
    
    console.log('PerformanceCharts - sessions:', sessions?.length, sessions?.slice(0, 3));

    // Group sessions by checklist_id
    const sessionsByChecklist = new Map<string, { 
      actual_minutes: number; 
      first_session_date: string | null; 
    }>();

    sessions?.forEach(session => {
      const checklistId = session.checklist_item_id;
      if (!checklistId) return;

      const existing = sessionsByChecklist.get(checklistId) || {
        actual_minutes: 0,
        first_session_date: null
      };

      existing.actual_minutes += session.duration_minutes || 0;
      
      if (!existing.first_session_date || session.started_at < existing.first_session_date) {
        existing.first_session_date = session.started_at;
      }

      sessionsByChecklist.set(checklistId, existing);
    });

    // Group and aggregate data by project
    const projectMap = new Map<string, PerformanceData>();
    
    allTasks?.forEach((task: any) => {
      const projectId = task.milestones?.projects?.id;
      const milestoneId = task.milestone_id;
      const checklistId = task.id;
      
      if (!projectId) return;
      
      if (!projectMap.has(projectId)) {
        projectMap.set(projectId, {
          project_id: projectId,
          project_title: task.milestones.projects.title,
          project_color: task.milestones.projects.color || '#6e56cf',
          actual_hours: 0,
          estimated_hours: 0,
          efficiency_ratio: 0,
          milestones: []
        });
      }
      
      const project = projectMap.get(projectId)!;
      let milestone = project.milestones.find(m => m.milestone_id === milestoneId);
      
      if (!milestone) {
        milestone = {
          milestone_id: milestoneId,
          milestone_title: task.milestones?.title || 'No milestone',
          actual_hours: 0,
          estimated_hours: 0,
          tasks: []
        };
        project.milestones.push(milestone);
      }
      
      const sessionData = sessionsByChecklist.get(checklistId) || {
        actual_minutes: 0,
        first_session_date: null
      };

      const performance = calculatePerformanceMetrics(
        sessionData.actual_minutes,
        task.est_minutes,
        task.due_date,
        milestone.milestone_title,
        project.project_title,
        sessionData.first_session_date,
        task.status as 'todo' | 'doing' | 'done'
      );

      const taskData = {
        task_id: checklistId,
        task_title: task.title || 'Unknown task',
        actual_hours: sessionData.actual_minutes / 60,
        estimated_hours: (task.est_minutes || 0) / 60,
        performance
      };
      
      milestone.tasks.push(taskData);
      
      // Add to totals
      milestone.actual_hours += taskData.actual_hours;
      milestone.estimated_hours += taskData.estimated_hours;
      project.actual_hours += taskData.actual_hours;
      project.estimated_hours += taskData.estimated_hours;
    });

    // Calculate efficiency ratios
    projectMap.forEach(project => {
      if (project.estimated_hours > 0) {
        project.efficiency_ratio = project.actual_hours / project.estimated_hours;
      }
    });

    const result = Array.from(projectMap.values())
      .filter(p => p.actual_hours > 0 || p.estimated_hours > 0)
      .sort((a, b) => b.actual_hours - a.actual_hours);
    
    console.log('PerformanceCharts - final result:', result.length, result);
    return result;
  }, ['analytics-performance', sqlDateRange, filters.projectIds]);

  // Process data for charts based on filter state
  const chartData = useMemo(() => {
    if (!performanceData) return { overview: [], milestones: [], tasks: [], statusDistribution: [] };

    // Project overview chart data (always shown)
    const overview = performanceData.map(project => ({
      name: project.project_title,
      actual: Math.round(project.actual_hours * 10) / 10,
      estimated: Math.round(project.estimated_hours * 10) / 10,
      efficiency: project.efficiency_ratio,
      color: project.project_color
    }));

    // Status distribution for all tasks
    const statusCounts = new Map<string, number>();
    performanceData.forEach(project => {
      project.milestones.forEach(milestone => {
        milestone.tasks.forEach(task => {
          const status = task.performance.status;
          statusCounts.set(status, (statusCounts.get(status) || 0) + 1);
        });
      });
    });

    const statusDistribution = Array.from(statusCounts.entries()).map(([status, count]) => ({
      name: status.charAt(0).toUpperCase() + status.slice(1),
      value: count,
      color: STATUS_COLORS[status as keyof typeof STATUS_COLORS]
    }));

    // Milestone data (shown when projects are filtered)
    const milestones = performanceData.flatMap(project =>
      project.milestones.map(milestone => ({
        name: `${project.project_title} - ${milestone.milestone_title}`,
        actual: Math.round(milestone.actual_hours * 10) / 10,
        estimated: Math.round(milestone.estimated_hours * 10) / 10,
        projectColor: project.project_color
      }))
    ).filter(m => m.actual > 0 || m.estimated > 0);

    // Task scatter data (shown when projects are filtered)
    const tasks = performanceData.flatMap(project =>
      project.milestones.flatMap(milestone =>
        milestone.tasks.map(task => ({
          actual: Math.round(task.actual_hours * 10) / 10,
          estimated: Math.round(task.estimated_hours * 10) / 10,
          name: task.task_title,
          status: task.performance.status,
          color: STATUS_COLORS[task.performance.status as keyof typeof STATUS_COLORS]
        }))
      )
    ).filter(t => t.actual > 0 || t.estimated > 0);

    return { overview, milestones, tasks, statusDistribution };
  }, [performanceData]);

  const chartConfig = {
    actual: {
      label: "Actual Hours",
      color: "hsl(var(--chart-1))"
    },
    estimated: {
      label: "Estimated Hours", 
      color: "hsl(var(--chart-2))"
    }
  };

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {[...Array(3)].map((_, i) => (
          <Card key={i} className="animate-pulse">
            <CardHeader>
              <div className="h-5 bg-muted rounded w-1/3" />
            </CardHeader>
            <CardContent>
              <div className="h-64 bg-muted rounded" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  if (!performanceData || performanceData.length === 0) {
    return (
      <EmptyState
        icon={TrendingUp}
        title="No performance data"
        description={filters.projectIds.length > 0 
          ? "No tasks with time estimates found for selected projects."
          : "No tasks with time estimates found for the selected time range."
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Project Performance Overview - Always shown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              Project Performance Overview
              {filters.projectIds.length > 0 && (
                <Badge variant="outline" className="text-xs">
                  {filters.projectIds.length} project{filters.projectIds.length > 1 ? 's' : ''} selected
                </Badge>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ChartContainer config={chartConfig} className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData.overview} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                  <XAxis 
                    dataKey="name" 
                    tick={{ fontSize: 12 }}
                    tickLine={false}
                    axisLine={false}
                    angle={-45}
                    textAnchor="end"
                    height={80}
                  />
                  <YAxis 
                    tick={{ fontSize: 12 }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <ChartTooltip 
                    content={({ active, payload, label }) => {
                      if (active && payload && payload.length) {
                        const data = payload[0].payload;
                        return (
                          <div className="bg-background border border-border rounded-lg p-3 shadow-md">
                            <p className="font-medium">{label}</p>
                            <p className="text-sm text-muted-foreground">
                              Actual: {data.actual}h • Estimated: {data.estimated}h
                            </p>
                            <p className="text-sm text-muted-foreground">
                              Efficiency: {data.efficiency > 0 ? `${Math.round(data.efficiency * 100)}%` : 'N/A'}
                            </p>
                          </div>
                        );
                      }
                      return null;
                    }}
                  />
                  <Bar dataKey="estimated" fill="var(--color-estimated)" radius={[0, 0, 4, 4]} />
                  <Bar dataKey="actual" fill="var(--color-actual)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartContainer>
          </CardContent>
        </Card>

        {/* Task Status Distribution */}
        {chartData.statusDistribution.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>Task Status Distribution</CardTitle>
            </CardHeader>
            <CardContent>
              <ChartContainer config={chartConfig} className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={chartData.statusDistribution}
                      cx="50%"
                      cy="50%"
                      innerRadius={40}
                      outerRadius={80}
                      dataKey="value"
                      stroke="hsl(var(--background))"
                      strokeWidth={2}
                    >
                      {chartData.statusDistribution.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <ChartTooltip 
                      content={({ active, payload }) => {
                        if (active && payload && payload.length) {
                          const data = payload[0].payload;
                          const total = chartData.statusDistribution.reduce((sum, item) => sum + item.value, 0);
                          const percentage = ((data.value / total) * 100).toFixed(1);
                          return (
                            <div className="bg-background border border-border rounded-lg p-3 shadow-md">
                              <p className="font-medium">{data.name}</p>
                              <p className="text-sm text-muted-foreground">
                                {data.value} tasks ({percentage}%)
                              </p>
                            </div>
                          );
                        }
                        return null;
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </ChartContainer>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Detailed charts shown when projects are filtered */}
      {filters.projectIds.length > 0 && (
        <div className="space-y-6">
          {/* Milestone Breakdown */}
          {chartData.milestones.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Target className="h-5 w-5" />
                  Milestone Performance Breakdown
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ChartContainer config={chartConfig} className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData.milestones} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                      <XAxis 
                        dataKey="name" 
                        tick={{ fontSize: 10 }}
                        tickLine={false}
                        axisLine={false}
                        angle={-45}
                        textAnchor="end"
                        height={100}
                      />
                      <YAxis 
                        tick={{ fontSize: 12 }}
                        tickLine={false}
                        axisLine={false}
                      />
                      <ChartTooltip 
                        content={({ active, payload, label }) => {
                          if (active && payload && payload.length) {
                            const data = payload[0].payload;
                            return (
                              <div className="bg-background border border-border rounded-lg p-3 shadow-md">
                                <p className="font-medium text-sm">{label}</p>
                                <p className="text-sm text-muted-foreground">
                                  Actual: {data.actual}h • Estimated: {data.estimated}h
                                </p>
                              </div>
                            );
                          }
                          return null;
                        }}
                      />
                      <Bar dataKey="estimated" fill="var(--color-estimated)" radius={[0, 0, 4, 4]} />
                      <Bar dataKey="actual" fill="var(--color-actual)" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </ChartContainer>
              </CardContent>
            </Card>
          )}

          {/* Task Performance Scatter Plot */}
          {chartData.tasks.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <AlertCircle className="h-5 w-5" />
                  Task Performance Analysis
                  <Badge variant="outline" className="text-xs">
                    Actual vs Estimated Hours
                  </Badge>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ChartContainer config={chartConfig} className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ScatterChart margin={{ top: 20, right: 20, bottom: 20, left: 20 }}>
                      <XAxis 
                        type="number" 
                        dataKey="estimated" 
                        name="Estimated Hours"
                        tick={{ fontSize: 12 }}
                        tickLine={false}
                        axisLine={false}
                      />
                      <YAxis 
                        type="number" 
                        dataKey="actual" 
                        name="Actual Hours"
                        tick={{ fontSize: 12 }}
                        tickLine={false}
                        axisLine={false}
                      />
                      <ChartTooltip 
                        cursor={{ strokeDasharray: '3 3' }}
                        content={({ active, payload }) => {
                          if (active && payload && payload.length) {
                            const data = payload[0].payload;
                            return (
                              <div className="bg-background border border-border rounded-lg p-3 shadow-md">
                                <p className="font-medium text-sm">{data.name}</p>
                                <p className="text-sm text-muted-foreground">
                                  Estimated: {data.estimated}h • Actual: {data.actual}h
                                </p>
                                <p className="text-sm">
                                  Status: <span className="capitalize">{data.status}</span>
                                </p>
                              </div>
                            );
                          }
                          return null;
                        }}
                      />
                      <ReferenceLine 
                        stroke="#666" 
                        strokeDasharray="5 5" 
                        segment={[
                          { x: 0, y: 0 }, 
                          { x: Math.max(...chartData.tasks.map(t => t.estimated)), y: Math.max(...chartData.tasks.map(t => t.estimated)) }
                        ]} 
                      />
                      <Scatter data={chartData.tasks} fill="hsl(var(--chart-1))">
                        {chartData.tasks.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Scatter>
                    </ScatterChart>
                  </ResponsiveContainer>
                </ChartContainer>
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}