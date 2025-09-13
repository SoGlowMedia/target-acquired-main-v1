import { useState, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ChartContainer } from '@/components/ui/chart';
import { SmartTooltip } from '@/components/ui/smart-tooltip';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useTasksWithPerformance } from '@/hooks/useTasksWithPerformance';
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, PieChart, Pie, Cell, ScatterChart, Scatter, CartesianGrid } from 'recharts';
import { TrendingUp, Target, Users, Filter, Milestone, BarChart3 } from 'lucide-react';

const STATUS_COLORS = {
  'ahead': '#22c55e',
  'on-track': '#3b82f6',
  'at-risk': '#f59e0b',
  'overrun': '#ef4444',
  'done': '#10b981',
  'unknown': '#6b7280'
};

export function AnalyticsChartsPerformance() {
  const { data: allTasks, loading } = useTasksWithPerformance();
  const [statusProjectFilter, setStatusProjectFilter] = useState<string>('all');
  const [efficiencyProjectFilter, setEfficiencyProjectFilter] = useState<string>('all');
  const [projectFilter, setProjectFilter] = useState<string>('all');
  const [milestoneFilter, setMilestoneFilter] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string | null>(null);
  
  // Hover state management for tooltips
  const [pieTooltipData, setPieTooltipData] = useState<any>(null);
  const [scatterTooltipData, setScatterTooltipData] = useState<any>(null);
  const [projectBarTooltipData, setProjectBarTooltipData] = useState<any>(null);
  const [milestoneBarTooltipData, setMilestoneBarTooltipData] = useState<any>(null);

  const chartConfig = {
    actual: {
      label: "Actual Hours",
      color: "hsl(var(--chart-1))",
    },
    estimated: {
      label: "Estimated Hours",
      color: "hsl(var(--muted-foreground))",
    },
  };

  // Get available projects
  const availableProjects = useMemo(() => {
    if (!allTasks) return [];
    
    const projectsMap = new Map<string, string>();
    allTasks.forEach(task => {
      if (task.project_id && task.project_title) {
        projectsMap.set(task.project_id, task.project_title);
      }
    });
    
    return Array.from(projectsMap.entries()).map(([id, name]) => ({
      id,
      name
    })).sort((a, b) => a.name.localeCompare(b.name));
  }, [allTasks]);

  // Status distribution data - show milestones when specific project selected
  const statusData = useMemo(() => {
    if (!allTasks) return [];
    
    const tasksToAnalyze = statusProjectFilter === 'all' 
      ? allTasks
      : allTasks.filter(task => task.project_id === statusProjectFilter);
    
    // If specific project selected, group by milestone, otherwise by status
    if (statusProjectFilter !== 'all') {
      const milestoneMap = new Map<string, { name: string; value: number; color: string }>();
      
      tasksToAnalyze.forEach(task => {
        const key = `${task.milestone_id}-${task.performance.status}`;
        const milestoneName = `${task.milestone_title} (${task.performance.status})`;
        const existing = milestoneMap.get(key);
        
        if (existing) {
          existing.value += 1;
        } else {
          milestoneMap.set(key, {
            name: milestoneName,
            value: 1,
            color: STATUS_COLORS[task.performance.status as keyof typeof STATUS_COLORS] || '#6b7280'
          });
        }
      });
      
      return Array.from(milestoneMap.values()).sort((a, b) => b.value - a.value);
    } else {
      // Default behavior - group by status
      const statusMap = new Map<string, number>();
      tasksToAnalyze.forEach(task => {
        const status = task.performance.status;
        statusMap.set(status, (statusMap.get(status) || 0) + 1);
      });
      
      return Array.from(statusMap.entries()).map(([status, count]) => ({
        name: status.charAt(0).toUpperCase() + status.slice(1).replace('-', ' '),
        value: count,
        color: STATUS_COLORS[status as keyof typeof STATUS_COLORS] || '#6b7280'
      })).sort((a, b) => b.value - a.value);
    }
  }, [allTasks, statusProjectFilter]);

  // Efficiency scatter data - with project color coding
  const efficiencyData = useMemo(() => {
    if (!allTasks) return [];
    
    const tasksToAnalyze = efficiencyProjectFilter === 'all'
      ? allTasks
      : allTasks.filter(task => task.project_id === efficiencyProjectFilter);
    
    return tasksToAnalyze
      .filter(task => task.est_minutes && task.est_minutes > 0)
      .map(task => {
        const actualMinutes = task.actual_minutes || 0;
        const estimatedMinutes = task.est_minutes || 0;
        const actual = Math.round(actualMinutes / 60 * 100) / 100;
        const estimated = Math.round(estimatedMinutes / 60 * 100) / 100;
        
        return {
          actual: isNaN(actual) ? 0 : Math.max(0, actual),
          estimated: isNaN(estimated) ? 0 : Math.max(0, estimated),
          taskName: task.task_title || 'Unknown',
          status: task.performance.status,
          projectName: task.project_title || 'Unknown Project',
          milestoneName: task.milestone_title || 'Unknown Milestone',
          milestoneColor: task.milestone_color || 'hsl(var(--chart-1))',
          projectColor: task.project_color || 'hsl(var(--chart-1))',
          efficiency: estimatedMinutes > 0 && actualMinutes >= 0
            ? Math.round((actualMinutes / estimatedMinutes) * 100) 
            : 0
        };
      })
      .filter(item => item.estimated > 0 && !isNaN(item.estimated) && !isNaN(item.actual))
      .slice(0, 100);
  }, [allTasks, efficiencyProjectFilter]);

  // Project efficiency data - always show all projects for this simplified chart
  const projectEfficiencyData = useMemo(() => {
    if (!allTasks) return [];
    
    // Always use all tasks for the simplified chart
    const tasksToAnalyze = allTasks;
    
    // Always group by project for the simplified view
    const projectMap = new Map<string, {
      projectName: string;
      actualMinutes: number;
      estimatedMinutes: number;
      taskCount: number;
      color: string;
    }>();
    
    tasksToAnalyze.forEach(task => {
      const projectId = task.project_id!;
      const existing = projectMap.get(projectId) || {
        projectName: task.project_title || 'Unknown Project',
        actualMinutes: 0,
        estimatedMinutes: 0,
        taskCount: 0,
        color: task.project_color || '#6b7280'
      };
      
      const actualMinutes = task.actual_minutes || 0;
      const estimatedMinutes = task.est_minutes || 0;
      
      existing.actualMinutes += isNaN(actualMinutes) ? 0 : actualMinutes;
      existing.estimatedMinutes += isNaN(estimatedMinutes) ? 0 : estimatedMinutes;
      existing.taskCount += 1;
      
      projectMap.set(projectId, existing);
    });
    
    return Array.from(projectMap.values())
      .filter(project => project.actualMinutes > 0 || project.estimatedMinutes > 0)
      .map(project => {
        const actualMinutes = project.actualMinutes || 0;
        const estimatedMinutes = project.estimatedMinutes || 0;
        const actualHours = Math.round(actualMinutes / 60 * 100) / 100;
        const estimatedHours = Math.round(estimatedMinutes / 60 * 100) / 100;
        
        return {
          projectName: project.projectName,
          actualHours: isNaN(actualHours) ? 0 : Math.max(0, actualHours),
          estimatedHours: isNaN(estimatedHours) ? 0 : Math.max(0, estimatedHours),
          efficiency: estimatedMinutes > 0 && actualMinutes >= 0
            ? Math.round((actualMinutes / estimatedMinutes) * 100) 
            : 0,
          taskCount: project.taskCount,
          color: project.color
        };
      })
      .sort((a, b) => b.actualHours - a.actualHours)
      .slice(0, 8);
  }, [allTasks]);

  // Milestone performance data
  const milestonePerformanceData = useMemo(() => {
    if (!allTasks) return [];
    
    const tasksToAnalyze = milestoneFilter === 'all'
      ? allTasks
      : allTasks.filter(task => task.project_title === milestoneFilter);
    
    const milestoneMap = new Map<string, {
      milestoneName: string;
      projectName: string;
      actualMinutes: number;
      estimatedMinutes: number;
      taskCount: number;
      projectColor: string;
    }>();
    
    tasksToAnalyze.forEach(task => {
      const key = `${task.milestone_id}-${task.project_id}`;
      const existing = milestoneMap.get(key) || {
        milestoneName: task.milestone_title || 'Unknown Milestone',
        projectName: task.project_title || 'Unknown Project',
        actualMinutes: 0,
        estimatedMinutes: 0,
        taskCount: 0,
        projectColor: task.project_color || '#6b7280'
      };
      
      const actualMinutes = task.actual_minutes || 0;
      const estimatedMinutes = task.est_minutes || 0;
      
      existing.actualMinutes += isNaN(actualMinutes) ? 0 : actualMinutes;
      existing.estimatedMinutes += isNaN(estimatedMinutes) ? 0 : estimatedMinutes;
      existing.taskCount += 1;
      
      milestoneMap.set(key, existing);
    });
    
    return Array.from(milestoneMap.values())
      .filter(milestone => milestone.actualMinutes > 0 || milestone.estimatedMinutes > 0)
      .map(milestone => {
        const actualMinutes = milestone.actualMinutes || 0;
        const estimatedMinutes = milestone.estimatedMinutes || 0;
        const actualHours = Math.round(actualMinutes / 60 * 100) / 100;
        const estimatedHours = Math.round(estimatedMinutes / 60 * 100) / 100;
        
        return {
          milestoneName: milestone.milestoneName,
          projectName: milestone.projectName,
          actualHours: isNaN(actualHours) ? 0 : Math.max(0, actualHours),
          estimatedHours: isNaN(estimatedHours) ? 0 : Math.max(0, estimatedHours),
          efficiency: estimatedMinutes > 0 && actualMinutes >= 0
            ? Math.round((actualMinutes / estimatedMinutes) * 100) 
            : 0,
          taskCount: milestone.taskCount,
          projectColor: milestone.projectColor
        };
      })
      .sort((a, b) => b.actualHours - a.actualHours)
      .slice(0, 10);
  }, [allTasks, milestoneFilter]);

  const handleStatusClick = (status: string) => {
    // Cross-chart filtering: when clicking on status, filter other charts
    if (selectedStatus === status) {
      setSelectedStatus(null);
    } else {
      setSelectedStatus(status);
    }
  };

  if (loading) {
    return (
      <div className="space-y-8 animate-fade-in">
        {/* Enhanced Section Header Skeleton */}
        <div className="space-y-3">
          <Skeleton className="h-7 w-64" />
          <Skeleton className="h-4 w-96" />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {[...Array(4)].map((_, i) => (
            <Card key={i} className="hover:shadow-lg transition-all duration-200 border-border/50">
              <CardHeader className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <Skeleton className="h-4 w-4" />
                    <Skeleton className="h-5 w-32" />
                    <Skeleton className="h-5 w-20" />
                  </div>
                  <Skeleton className="h-8 w-40" />
                </div>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div className="flex justify-between items-center">
                    <Skeleton className="h-4 w-24" />
                    <Skeleton className="h-4 w-16" />
                  </div>
                  <div className="relative">
                    <Skeleton className="h-48 w-full rounded-lg" />
                    <div className="absolute inset-0 -translate-x-full animate-[shimmer_2s_infinite] bg-gradient-to-r from-transparent via-white/10 to-transparent" />
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  if (!allTasks || allTasks.length === 0) {
    return (
      <div className="animate-fade-in">
        <EmptyState
          icon={BarChart3}
          title="No performance data available"
          description="Start tracking time on your tasks to see detailed performance analytics and insights."
          className="py-16"
        />
      </div>
    );
  }

  return (
    <div className="space-y-4 animate-fade-in">
      {/* Enhanced Section Header */}
      <div className="space-y-1">
        <h2 className="text-2xl font-bold tracking-tight">Performance Analysis</h2>
        <p className="text-muted-foreground max-w-2xl">
          Comprehensive analysis of task efficiency, project performance, and milestone progress
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Task Status Distribution */}
        <Card className="group hover:shadow-xl transition-all duration-300 border-border/50 hover:border-border bg-card/50 backdrop-blur-sm">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center justify-between text-base">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-lg bg-primary/10 group-hover:bg-primary/20 transition-colors">
                  <Target className="h-4 w-4 text-primary" />
                </div>
                <span className="font-semibold">Task Status Distribution</span>
                {selectedStatus && (
                  <Badge variant="outline" className="text-xs bg-blue-50 text-blue-700 border-blue-200 animate-scale-in">
                    Filtered: {selectedStatus}
                  </Badge>
                )}
              </div>
               <div className="flex items-center gap-2">
                <Select value={statusProjectFilter} onValueChange={setStatusProjectFilter}>
                  <SelectTrigger className="w-40 h-8 border-border/50 hover:border-border focus:ring-1 focus:ring-primary/20 transition-all">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="z-50 border-border/50 bg-background/95 backdrop-blur-sm">
                    <SelectItem value="all">All Projects</SelectItem>
                    {availableProjects.map((project) => (
                      <SelectItem key={project.id} value={project.id} className="hover:bg-muted/50">
                        {project.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            {statusData.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2">
                  <div className="relative">
                    <ChartContainer config={chartConfig} className="h-36 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart 
                          margin={{ top: 5, right: 5, left: 5, bottom: 5 }}
                          onMouseMove={(e: any) => {
                            if (e && e.activePayload && e.activePayload.length > 0) {
                              setPieTooltipData(e.activePayload[0].payload);
                            }
                          }}
                          onMouseLeave={() => setPieTooltipData(null)}
                        >
                          <Pie
                            data={statusData}
                            cx="50%"
                            cy="50%"
                            innerRadius={25}
                            outerRadius={55}
                            fill="#8884d8"
                            dataKey="value"
                            stroke="hsl(var(--background))"
                            strokeWidth={2}
                            onClick={(data) => handleStatusClick(data.name)}
                            className="cursor-pointer"
                          >
                            {statusData.map((entry, index) => {
                              const isSelected = selectedStatus === entry.name;
                              const opacity = selectedStatus && !isSelected ? 0.3 : 1;
                              return (
                                <Cell 
                                  key={`cell-${index}`} 
                                  fill={entry.color}
                                  fillOpacity={opacity}
                                  className="hover:opacity-80 cursor-pointer transition-opacity"
                                />
                              );
                            })}
                          </Pie>
                        </PieChart>
                      </ResponsiveContainer>
                    </ChartContainer>
                    <SmartTooltip
                      active={!!pieTooltipData}
                      content={pieTooltipData && (
                        <div>
                          <p className="font-medium">{pieTooltipData.name}</p>
                          <p className="text-sm text-muted-foreground">
                            {pieTooltipData.value} task{pieTooltipData.value === 1 ? '' : 's'}
                          </p>
                          <p className="text-xs text-blue-600 mt-1">
                            Click to filter other charts
                          </p>
                        </div>
                      )}
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <h4 className="font-medium text-sm text-muted-foreground mb-2">Status Breakdown</h4>
                  <div className="space-y-1 max-h-28 overflow-y-auto">
                    {statusData.map((status) => (
                      <div key={status.name} className="flex items-center justify-between text-sm">
                        <div className="flex items-center gap-2">
                          <div
                            className="w-3 h-3 rounded-full"
                            style={{ backgroundColor: status.color }}
                          />
                          <span className="truncate">{status.name}</span>
                        </div>
                        <Badge variant="secondary" className="text-xs">
                          {status.value}
                        </Badge>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-center py-8 text-muted-foreground">
                No status data available
              </div>
            )}
          </CardContent>
        </Card>

        {/* Task Efficiency Scatter Plot */}
        <Card className="group hover:shadow-xl transition-all duration-300 border-border/50 hover:border-border bg-card/50 backdrop-blur-sm">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center justify-between text-base">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-lg bg-primary/10 group-hover:bg-primary/20 transition-colors">
                  <TrendingUp className="h-4 w-4 text-primary" />
                </div>
                <span className="font-semibold">Task Efficiency Analysis</span>
                <Badge variant="outline" className="text-xs bg-purple-50 text-purple-700 border-purple-200">
                  Actual vs Estimated
                </Badge>
              </div>
              <div className="flex items-center gap-2">
                <Select value={efficiencyProjectFilter} onValueChange={setEfficiencyProjectFilter}>
                  <SelectTrigger className="w-40 h-8 border-border/50 hover:border-border focus:ring-1 focus:ring-primary/20 transition-all">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="z-50 border-border/50 bg-background/95 backdrop-blur-sm">
                    <SelectItem value="all">All Projects</SelectItem>
                    {availableProjects.map((project) => (
                      <SelectItem key={project.id} value={project.id} className="hover:bg-muted/50">
                        {project.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </CardTitle>
          </CardHeader>
           <CardContent className="pt-0">
            {efficiencyData.length > 0 ? (
              <div className="relative">
                <ChartContainer config={chartConfig} className="h-48 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ScatterChart
                      data={efficiencyData}
                      margin={{ top: 10, right: 15, left: 25, bottom: 15 }}
                      onMouseMove={(e: any) => {
                        if (e && e.activePayload && e.activePayload.length > 0) {
                          setScatterTooltipData(e.activePayload[0].payload);
                        }
                      }}
                      onMouseLeave={() => setScatterTooltipData(null)}
                    >
                      <CartesianGrid 
                        stroke="hsl(var(--border))" 
                        strokeDasharray="2 2" 
                        strokeOpacity={0.3} 
                      />
                      <XAxis 
                        dataKey="estimated"
                        type="number" 
                        name="Estimated Hours"
                        unit="h"
                        tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }}
                        tickLine={{ stroke: 'hsl(var(--border))', strokeWidth: 1 }}
                        axisLine={{ stroke: 'hsl(var(--border))', strokeWidth: 1 }}
                        height={25}
                      />
                      <YAxis 
                        dataKey="actual"
                        type="number" 
                        name="Actual Hours" 
                        unit="h"
                        tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }}
                        tickLine={{ stroke: 'hsl(var(--border))', strokeWidth: 1 }}
                        axisLine={{ stroke: 'hsl(var(--border))', strokeWidth: 1 }}
                        width={35}
                      />
                      <Scatter
                        data={efficiencyData}
                        shape={(props: any) => {
                          const { cx, cy, payload } = props;
                          const color = payload?.milestoneColor || 'hsl(var(--chart-1))';
                          
                          return (
                            <circle
                              cx={cx}
                              cy={cy}
                              r={4}
                              fill={color}
                              stroke="hsl(var(--background))"
                              strokeWidth={1}
                              className="hover:scale-110 hover:stroke-primary transition-all duration-200 cursor-pointer"
                            />
                          );
                        }}
                      />
                    </ScatterChart>
                  </ResponsiveContainer>
                </ChartContainer>
                <SmartTooltip
                  active={!!scatterTooltipData}
                  content={scatterTooltipData && (
                    <div className="max-w-xs">
                      <p className="font-semibold text-sm">{scatterTooltipData.taskName}</p>
                      <p className="text-xs text-muted-foreground mb-2">
                        Project: {scatterTooltipData.projectName}
                      </p>
                      <p className="text-xs text-muted-foreground mb-2">
                        Milestone: {scatterTooltipData.milestoneName}
                      </p>
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div className="bg-muted/50 rounded-lg p-2">
                          <p className="text-muted-foreground">Estimated</p>
                          <p className="font-medium">{scatterTooltipData.estimated}h</p>
                        </div>
                        <div className="bg-muted/50 rounded-lg p-2">
                          <p className="text-muted-foreground">Actual</p>
                          <p className="font-medium">{scatterTooltipData.actual}h</p>
                        </div>
                      </div>
                      <div className={`text-xs font-semibold mt-2 p-2 rounded-lg ${scatterTooltipData.efficiency <= 100 ? 'text-emerald-600 bg-emerald-100' : 'text-red-600 bg-red-100'}`}>
                        {scatterTooltipData.efficiency}% efficiency • {scatterTooltipData.efficiency <= 100 ? 'Under/On budget' : 'Over budget'}
                      </div>
                    </div>
                  )}
                />
              </div>
            ) : (
              <div className="text-center py-8 text-muted-foreground">
                <div className="w-12 h-12 mx-auto mb-3 rounded-full bg-muted/30 flex items-center justify-center">
                  <TrendingUp className="h-6 w-6" />
                </div>
                <p className="font-medium">No efficiency data available</p>
                <p className="text-sm mt-1">Add estimated hours to your tasks to see efficiency analysis</p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Project Efficiency Comparison */}
        <Card className="group hover:shadow-xl transition-all duration-300 border-border/50 hover:border-border bg-card/50 backdrop-blur-sm">
          <CardHeader className="pb-4 px-6 pt-6">
            <CardTitle className="flex items-center justify-between text-base">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-lg bg-primary/10 group-hover:bg-primary/20 transition-colors">
                  <Users className="h-4 w-4 text-primary" />
                </div>
                <span className="font-semibold">Project Efficiency Comparison</span>
                <Badge variant="outline" className="text-xs bg-green-50 text-green-700 border-green-200">
                  All Projects
                </Badge>
              </div>
              <div className="flex items-center gap-2">
                {/* Empty space to match milestone chart header height */}
                <div className="w-40 h-8"></div>
              </div>
            </CardTitle>
          </CardHeader>
          <CardContent className="px-6 pb-6 pt-0">
            {projectEfficiencyData.length > 0 ? (
              <div className="relative">
                <ChartContainer config={chartConfig} className="h-48 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                     <BarChart 
                       data={projectEfficiencyData} 
                       margin={{ top: 20, right: 20, left: 20, bottom: 20 }}
                       onMouseMove={(e: any) => {
                         if (e && e.activePayload && e.activePayload.length > 0) {
                           setProjectBarTooltipData(e.activePayload[0].payload);
                         }
                       }}
                       onMouseLeave={() => setProjectBarTooltipData(null)}
                     >
                       <CartesianGrid 
                         stroke="hsl(var(--border))" 
                         strokeDasharray="2 2" 
                         strokeOpacity={0.2} 
                       />
                       <XAxis
                        dataKey="projectName" 
                        tick={false}
                        tickLine={false}
                        axisLine={false}
                        height={20}
                      />
                      <YAxis 
                        tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }} 
                        tickLine={false}
                        axisLine={false}
                        width={30}
                      />
                      <Bar 
                        dataKey="actualHours" 
                        radius={[4, 4, 0, 0]}
                        shape={(props: any) => {
                          const { x, y, width, height, payload } = props;
                          const color = payload?.color || 'hsl(var(--chart-1))';
                          
                          return (
                            <rect
                              x={x}
                              y={y}
                              width={width}
                              height={height}
                              fill={color}
                              rx={4}
                              ry={4}
                            />
                          );
                        }}
                      />
                      <Bar 
                        dataKey="estimatedHours" 
                        radius={[4, 4, 0, 0]}
                        shape={(props: any) => {
                          const { x, y, width, height, payload } = props;
                          
                          return (
                            <rect
                              x={x}
                              y={y}
                              width={width}
                              height={height}
                              fill="hsl(var(--muted-foreground))"
                              fillOpacity={0.7}
                              rx={4}
                              ry={4}
                              stroke="hsl(var(--background))"
                              strokeWidth={1}
                            />
                          );
                        }}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </ChartContainer>
                <SmartTooltip
                  active={!!projectBarTooltipData}
                  content={projectBarTooltipData && (
                    <div>
                      <p className="font-medium">{projectBarTooltipData.projectName}</p>
                      <div className="space-y-1 text-sm">
                        <p>Actual: {projectBarTooltipData.actualHours}h</p>
                        <p>Estimated: {projectBarTooltipData.estimatedHours}h</p>
                        <p>Efficiency: {projectBarTooltipData.efficiency}%</p>
                        <p className="text-muted-foreground">{projectBarTooltipData.taskCount} tasks</p>
                      </div>
                    </div>
                  )}
                />
              </div>
            ) : (
              <div className="text-center py-8 text-muted-foreground">
                No project efficiency data available
              </div>
            )}
          </CardContent>
        </Card>

        {/* Milestone Performance Analysis */}
        <Card className="group hover:shadow-xl transition-all duration-300 border-border/50 hover:border-border bg-card/50 backdrop-blur-sm">
          <CardHeader className="pb-4 px-6 pt-6">
            <CardTitle className="flex items-center justify-between text-base">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-lg bg-primary/10 group-hover:bg-primary/20 transition-colors">
                  <Milestone className="h-4 w-4 text-primary" />
                </div>
                <span className="font-semibold">Milestone Performance Analysis</span>
                <Badge variant="outline" className="text-xs bg-orange-50 text-orange-700 border-orange-200">
                  By Project
                </Badge>
              </div>
              <div className="flex items-center gap-2">
                <Select value={milestoneFilter} onValueChange={setMilestoneFilter}>
                  <SelectTrigger className="w-40 h-8 border-border/50 hover:border-border focus:ring-1 focus:ring-primary/20 transition-all">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="z-50 border-border/50 bg-background/95 backdrop-blur-sm">
                    <SelectItem value="all">All Projects</SelectItem>
                    {availableProjects.map((project) => (
                      <SelectItem key={project.id} value={project.name} className="hover:bg-muted/50">
                        {project.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </CardTitle>
          </CardHeader>
          <CardContent className="px-6 pb-6 pt-0">
            {milestonePerformanceData.length > 0 ? (
              <div className="relative">
                <ChartContainer config={chartConfig} className="h-48 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart 
                      data={milestonePerformanceData} 
                      margin={{ top: 20, right: 20, left: 20, bottom: 20 }}
                      onMouseMove={(e: any) => {
                        if (e && e.activePayload && e.activePayload.length > 0) {
                          setMilestoneBarTooltipData(e.activePayload[0].payload);
                        }
                      }}
                      onMouseLeave={() => setMilestoneBarTooltipData(null)}
                    >
                      <CartesianGrid 
                        stroke="hsl(var(--border))" 
                        strokeDasharray="2 2" 
                        strokeOpacity={0.2} 
                      />
                      <XAxis 
                        dataKey="milestoneName" 
                        tick={false}
                        tickLine={false}
                        axisLine={false}
                        height={20}
                      />
                      <YAxis 
                        tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }} 
                        tickLine={false}
                        axisLine={false}
                        width={30}
                      />
                      <Bar 
                        dataKey="actualHours" 
                        radius={[4, 4, 0, 0]}
                        shape={(props: any) => {
                          const color = props.payload?.projectColor || 'hsl(var(--chart-1))';
                          
                          return (
                            <rect
                              x={props.x}
                              y={props.y}
                              width={props.width}
                              height={props.height}
                              fill={color}
                              rx={4}
                              ry={4}
                              className="hover:opacity-80 transition-opacity cursor-pointer"
                            />
                          );
                        }}
                      />
                      <Bar 
                        dataKey="estimatedHours" 
                        radius={[4, 4, 0, 0]}
                        shape={(props: any) => {
                          
                          return (
                            <rect
                              x={props.x}
                              y={props.y}
                              width={props.width}
                              height={props.height}
                              fill="hsl(var(--muted-foreground))"
                              fillOpacity={0.7}
                              rx={4}
                              ry={4}
                              stroke="hsl(var(--background))"
                              strokeWidth={1}
                              className="hover:opacity-80 transition-opacity cursor-pointer"
                            />
                          );
                        }}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </ChartContainer>
                <SmartTooltip
                  active={!!milestoneBarTooltipData}
                  content={milestoneBarTooltipData && (
                    <div>
                      <p className="font-semibold text-sm">{milestoneBarTooltipData.milestoneName}</p>
                      <p className="text-xs text-muted-foreground mb-3">{milestoneBarTooltipData.projectName}</p>
                      <div className="grid grid-cols-2 gap-2 text-xs mb-3">
                        <div className="bg-muted/50 rounded-lg p-2">
                          <p className="text-muted-foreground">Actual</p>
                          <p className="font-medium">{milestoneBarTooltipData.actualHours}h</p>
                        </div>
                        <div className="bg-muted/50 rounded-lg p-2">
                          <p className="text-muted-foreground">Estimated</p>
                          <p className="font-medium">{milestoneBarTooltipData.estimatedHours}h</p>
                        </div>
                      </div>
                      <div className="flex justify-between items-center text-xs">
                        <span className="font-medium">Efficiency: {milestoneBarTooltipData.efficiency}%</span>
                        <span className="text-muted-foreground">{milestoneBarTooltipData.taskCount} tasks</span>
                      </div>
                    </div>
                  )}
                />
              </div>
            ) : (
              <div className="text-center py-8 text-muted-foreground">
                <div className="w-12 h-12 mx-auto mb-3 rounded-full bg-muted/30 flex items-center justify-center">
                  <Milestone className="h-6 w-6" />
                </div>
                <p className="font-medium">No milestone performance data available</p>
                <p className="text-sm mt-1">Track progress across project milestones to see performance insights</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}