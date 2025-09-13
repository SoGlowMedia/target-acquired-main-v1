import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { useGuardedQuery } from '@/lib/guardedQuery';
import { supabase } from '@/integrations/supabase/client';
import { useAnalyticsFilters } from '@/hooks/useAnalyticsFilters';
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, PieChart, Pie, Cell, LineChart, Line, Legend } from 'recharts';
import { format, eachDayOfInterval, parseISO } from 'date-fns';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { BarChart3, TrendingUp, Share2, Download } from 'lucide-react';
import { AnalyticsChartsPerformance } from './AnalyticsChartsPerformance';
import { useToast } from '@/hooks/use-toast';

const COLORS = ['#8884d8', '#82ca9d', '#ffc658', '#ff7300', '#00C49F', '#FFBB28', '#FF8042'];

export function AnalyticsCharts() {
  const { filters, sqlDateRange } = useAnalyticsFilters();
  const [chartMode, setChartMode] = useState<'hours' | 'sessions'>('hours');
  const { toast } = useToast();

  const handleExport = () => {
    // Create CSV data from charts (simplified implementation)
    toast({
      title: "Export functionality",
      description: "Chart export feature coming soon!",
    });
  };

  const handleShare = () => {
    const url = window.location.href;
    navigator.clipboard.writeText(url);
    toast({
      title: "Link copied",
      description: "Dashboard link copied to clipboard",
    });
  };

  // Fetch daily focus data - always show all projects on Charts tab
  const { data: dailyData, isLoading: dailyLoading } = useGuardedQuery(async () => {
    // Always use simple query without project filtering for Charts tab
    const { data, error } = await supabase
      .from('focus_sessions')
      .select('duration_minutes, started_at, checklist_item_id')
      .gte('started_at', sqlDateRange.from)
      .lte('started_at', sqlDateRange.to)
      .order('started_at');
    
    if (error) throw error;
    return data || [];
  }, ['analytics-daily-charts', sqlDateRange]);

  // Fetch project breakdown data - always show all projects on Charts tab
  const { data: projectData, isLoading: projectLoading } = useGuardedQuery(async () => {
    const { data, error } = await supabase
      .from('focus_sessions')
      .select(`
        duration_minutes,
        checklist_items!inner(
          milestones!inner(
            projects!inner(id, title, color)
          )
        )
      `)
      .gte('started_at', sqlDateRange.from)
      .lte('started_at', sqlDateRange.to);
    
    if (error) throw error;
    return data || [];
  }, ['analytics-projects-charts', sqlDateRange]);

  // Process daily data for chart
  const dailyChartData = useMemo(() => {
    if (!dailyData) return [];
    
    const days = eachDayOfInterval({
      start: new Date(sqlDateRange.from),
      end: new Date(sqlDateRange.to)
    });
    
    const dailyMap = new Map();
    
    // Initialize all days with 0
    days.forEach(day => {
      dailyMap.set(format(day, 'yyyy-MM-dd'), {
        date: format(day, 'MMM dd'),
        sessions: 0,
        minutes: 0,
        hours: 0
      });
    });
    
    // Add actual data
    dailyData.forEach(session => {
      const date = format(parseISO(session.started_at), 'yyyy-MM-dd');
      const existing = dailyMap.get(date);
      if (existing) {
        existing.sessions += 1;
        existing.minutes += session.duration_minutes || 0;
        existing.hours = Math.round((existing.minutes / 60) * 10) / 10;
      }
    });
    
    return Array.from(dailyMap.values());
  }, [dailyData, sqlDateRange]);

  // Process project data for pie chart
  const projectChartData = useMemo(() => {
    if (!projectData) return [];
    
    const projectMap = new Map();
    
    projectData.forEach(session => {
      const project = session.checklist_items?.milestones?.projects;
      if (project) {
        const key = project.id;
        const existing = projectMap.get(key);
        if (existing) {
          existing.value += session.duration_minutes || 0;
        } else {
          projectMap.set(key, {
            name: project.title,
            value: session.duration_minutes || 0,
            color: project.color || '#8884d8'
          });
        }
      }
    });
    
    return Array.from(projectMap.values())
      .filter(item => item.value > 0)
      .sort((a, b) => b.value - a.value);
  }, [projectData]);

  const chartConfig = {
    sessions: {
      label: "Sessions",
      color: "hsl(var(--chart-1))",
    },
    hours: {
      label: "Hours",
      color: "hsl(var(--chart-2))",
    },
  };

  if (dailyLoading || projectLoading) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {[...Array(3)].map((_, i) => (
          <Card key={i} className="animate-pulse">
            <CardHeader className="pb-3">
              <div className="h-5 bg-muted rounded w-1/3" />
            </CardHeader>
            <CardContent className="pt-0">
              <div className="h-48 bg-muted rounded" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  if (!dailyData || dailyData.length === 0) {
    return (
      <EmptyState
        icon={BarChart3}
        title="No data available"
        description="No focus sessions found for the selected time range."
      />
    );
  }

  return (
    <div className="space-y-4">
      {/* All Time Data Title - Inline with Actions */}
      <div className="flex items-center justify-between">
        <div className="space-y-1">
          <h2 className="text-2xl font-bold tracking-tight">All Time Data</h2>
          <p className="text-muted-foreground">
            Complete overview of your focus sessions and project time tracking
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleShare} className="gap-2">
            <Share2 className="h-4 w-4" />
            Share
          </Button>
          <Button variant="outline" size="sm" onClick={handleExport} className="gap-2">
            <Download className="h-4 w-4" />
            Export
          </Button>
        </div>
      </div>

      {/* Chart Mode Toggle */}
      <div className="flex justify-center">
        <div className="flex rounded-lg border p-1 bg-muted/50">
          <Button
            variant={chartMode === 'hours' ? 'default' : 'ghost'}
            size="sm"
            onClick={() => setChartMode('hours')}
            className="flex items-center gap-2 text-sm"
          >
            <TrendingUp className="h-4 w-4" />
            Hours
          </Button>
          <Button
            variant={chartMode === 'sessions' ? 'default' : 'ghost'}
            size="sm"
            onClick={() => setChartMode('sessions')}
            className="flex items-center gap-2 text-sm"
          >
            <BarChart3 className="h-4 w-4" />
            Sessions
          </Button>
        </div>
      </div>

      {/* Main Charts Grid - Side by Side */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* Daily Focus Trends */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center justify-between">
              Daily Focus {chartMode === 'hours' ? 'Time' : 'Sessions'}
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <ChartContainer config={chartConfig} className="h-48 w-full">
              <ResponsiveContainer width="100%" height="100%">
                {chartMode === 'hours' ? (
                  <LineChart data={dailyChartData} margin={{ top: 10, right: 10, left: 10, bottom: 10 }}>
                    <XAxis 
                      dataKey="date" 
                      tick={false}
                      tickLine={false}
                      axisLine={false}
                      height={30}
                    />
                    <YAxis 
                      tick={{ fontSize: 11 }}
                      tickLine={false}
                      axisLine={false}
                      width={40}
                    />
                    <ChartTooltip 
                      content={({ active, payload, label }) => {
                        if (active && payload && payload.length) {
                          return (
                            <div className="bg-background border border-border rounded-lg p-3 shadow-md">
                              <p className="font-medium">{label}</p>
                              <p className="text-sm text-muted-foreground">
                                {payload[0].value} hours • {dailyChartData.find(d => d.date === label)?.sessions} sessions
                              </p>
                            </div>
                          );
                        }
                        return null;
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="hours"
                      stroke="var(--color-hours)"
                      strokeWidth={2}
                      dot={{ fill: "var(--color-hours)", strokeWidth: 2, r: 4 }}
                      activeDot={{ r: 6, stroke: "var(--color-hours)", strokeWidth: 2 }}
                    />
                  </LineChart>
                ) : (
                  <BarChart data={dailyChartData} margin={{ top: 10, right: 10, left: 10, bottom: 10 }}>
                    <XAxis 
                      dataKey="date" 
                      tick={false}
                      tickLine={false}
                      axisLine={false}
                      height={30}
                    />
                    <YAxis 
                      tick={{ fontSize: 11 }}
                      tickLine={false}
                      axisLine={false}
                      width={40}
                    />
                    <ChartTooltip 
                      content={({ active, payload, label }) => {
                        if (active && payload && payload.length) {
                          return (
                            <div className="bg-background border border-border rounded-lg p-3 shadow-md">
                              <p className="font-medium">{label}</p>
                              <p className="text-sm text-muted-foreground">
                                {payload[0].value} sessions • {dailyChartData.find(d => d.date === label)?.hours}h
                              </p>
                            </div>
                          );
                        }
                        return null;
                      }}
                    />
                    <Bar 
                      dataKey="sessions" 
                      fill="var(--color-sessions)"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                )}
              </ResponsiveContainer>
            </ChartContainer>
          </CardContent>
        </Card>

        {/* Project Breakdown */}
        {projectChartData.length > 0 ? (
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center justify-between">
                Time by Project
                <Badge variant="outline" className="text-xs">
                  {projectChartData.length} project{projectChartData.length > 1 ? 's' : ''}
                </Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className="lg:col-span-2">
                  <ChartContainer config={chartConfig} className="h-48 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart margin={{ top: 5, right: 5, left: 5, bottom: 5 }}>
                        <Pie
                          data={projectChartData}
                          cx="50%"
                          cy="50%"
                          innerRadius={40}
                          outerRadius={75}
                          fill="#8884d8"
                          dataKey="value"
                          stroke="hsl(var(--background))"
                          strokeWidth={2}
                        >
                          {projectChartData.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={entry.color || COLORS[index % COLORS.length]} />
                          ))}
                        </Pie>
                        <ChartTooltip 
                          content={({ active, payload }) => {
                            if (active && payload && payload.length) {
                              const data = payload[0].payload;
                              const total = projectChartData.reduce((sum, item) => sum + item.value, 0);
                              const percentage = ((data.value / total) * 100).toFixed(1);
                              return (
                                <div className="bg-background border border-border rounded-lg p-3 shadow-md">
                                  <p className="font-medium">{data.name}</p>
                                  <p className="text-sm text-muted-foreground">
                                    {Math.round(data.value / 60 * 10) / 10} hours ({percentage}%)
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
                </div>
                <div className="space-y-1">
                  <h4 className="font-medium text-sm text-muted-foreground mb-2">Project Breakdown</h4>
                  <div className="space-y-1 max-h-44 overflow-y-auto">
                    {projectChartData.map((project, index) => {
                      const total = projectChartData.reduce((sum, item) => sum + item.value, 0);
                      const percentage = ((project.value / total) * 100).toFixed(1);
                      return (
                        <div key={project.name} className="flex items-center justify-between text-sm">
                          <div className="flex items-center gap-2 flex-1 min-w-0">
                            <div
                              className="w-3 h-3 rounded-full flex-shrink-0"
                              style={{ backgroundColor: project.color || COLORS[index % COLORS.length] }}
                            />
                            <span className="truncate">{project.name}</span>
                          </div>
                          <div className="text-xs text-muted-foreground flex items-center gap-2">
                            <span>{Math.round(project.value / 60 * 10) / 10}h</span>
                            <Badge variant="secondary" className="text-xs">
                              {percentage}%
                            </Badge>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader className="pb-3">
              <CardTitle>Time by Project</CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              <EmptyState
                icon={BarChart3}
                title="No project data"
                description="No focus time recorded for projects in the selected range."
              />
            </CardContent>
          </Card>
        )}
      </div>

      <AnalyticsChartsPerformance />
    </div>
  );
}