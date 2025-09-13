import { useState, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ChartContainer, ChartTooltip } from '@/components/ui/chart';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useDetailsPerformanceForCharts } from '@/hooks/useDetailsPerformanceForCharts';
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, PieChart, Pie, Cell, ScatterChart, Scatter } from 'recharts';
import { TrendingUp, Target, Users, Filter } from 'lucide-react';

export function AnalyticsDetailsPerformanceCharts() {
  const { data, loading, hasProjectFilter } = useDetailsPerformanceForCharts();
  const [projectFilter, setProjectFilter] = useState<string>('all');
  const [milestoneFilter, setMilestoneFilter] = useState<string>('all');
  const [statusProjectFilter, setStatusProjectFilter] = useState<string>('all');
  const [efficiencyProjectFilter, setEfficiencyProjectFilter] = useState<string>('all');
  
  const chartConfig = {
    actual: {
      label: "Actual Hours",
      color: "hsl(var(--chart-1))",
    },
    estimated: {
      label: "Estimated Hours",
      color: "hsl(var(--chart-2))",
    },
  };

  if (loading) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {[...Array(4)].map((_, i) => (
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

  if (!data || (data.allTaskStatusDistribution.length === 0 && data.projectEfficiency.length === 0)) {
    return (
      <EmptyState
        icon={TrendingUp}
        title="No performance data available"
        description="No tasks with performance metrics found."
      />
    );
  }

  // Get available projects from hook
  const availableProjects = data?.availableProjects || [];

  // Compute status distribution based on selected project
  const statusData = useMemo(() => {
    if (!data?.tasksWithStatus) return [];
    
    const tasksToAnalyze = statusProjectFilter === 'all' 
      ? data.tasksWithStatus 
      : data.tasksWithStatus.filter(task => task.projectId === statusProjectFilter);
    
    const statusMap = new Map<string, number>();
    tasksToAnalyze.forEach(task => {
      const status = task.status;
      statusMap.set(status, (statusMap.get(status) || 0) + 1);
    });
    
    const STATUS_COLORS = {
      'ahead': '#22c55e',
      'on-track': '#3b82f6', 
      'at-risk': '#f59e0b',
      'overrun': '#ef4444',
      'done': '#10b981',
      'unknown': '#6b7280'
    };
    
    return Array.from(statusMap.entries()).map(([status, count]) => ({
      name: status.charAt(0).toUpperCase() + status.slice(1).replace('-', ' '),
      value: count,
      color: STATUS_COLORS[status as keyof typeof STATUS_COLORS] || '#6b7280'
    })).sort((a, b) => b.value - a.value);
  }, [data?.tasksWithStatus, statusProjectFilter]);

  // Compute efficiency data based on selected project 
  const efficiencyData = useMemo(() => {
    if (!data?.tasksWithStatus) return [];
    
    const tasksToAnalyze = efficiencyProjectFilter === 'all'
      ? data.tasksWithStatus
      : data.tasksWithStatus.filter(task => task.projectId === efficiencyProjectFilter);
    
    return tasksToAnalyze
      .filter(task => task.estimatedMinutes > 0)
      .map(task => {
        const actual = Math.round(task.actualMinutes / 60 * 100) / 100;
        const estimated = Math.round(task.estimatedMinutes / 60 * 100) / 100;
        const varianceHours = Math.round((task.actualMinutes - task.estimatedMinutes) / 60 * 100) / 100;
        
        return {
          actual: isNaN(actual) ? 0 : Math.max(0, actual),
          estimated: isNaN(estimated) ? 0 : Math.max(0, estimated),
          taskName: task.taskName,
          status: task.status,
          projectName: task.projectName,
          efficiency: task.efficiency,
          varianceHours
        };
      })
      .filter(item => item.estimated > 0 && !isNaN(item.estimated) && !isNaN(item.actual))
      .slice(0, 100);
  }, [data?.tasksWithStatus, efficiencyProjectFilter]);

  // Filter data based on local selections
  const filteredProjectData = projectFilter === 'all' 
    ? data?.projectEfficiency || []
    : (data?.projectEfficiency || []).filter(p => p.projectName === projectFilter);

  const filteredMilestoneData = milestoneFilter === 'all'
    ? data?.milestonePerformance || []
    : (data?.milestonePerformance || []).filter(m => m.projectName === milestoneFilter);

  // Custom Bar component for project colors
  const CustomProjectBar = (props: any) => {
    const { payload, ...rest } = props;
    return <Bar {...rest} fill={payload?.color || 'hsl(var(--chart-1))'} />;
  };

  // Custom Bar component for milestone colors
  const CustomMilestoneBar = (props: any) => {
    const { payload, ...rest } = props;
    return <Bar {...rest} fill={payload?.projectColor || 'hsl(var(--chart-1))'} />;
  };

  return (
    <div className="space-y-4">
      {/* Section Header */}
      <div className="flex items-center justify-between">
        <div className="space-y-1">
          <h3 className="text-lg font-medium">Performance Analysis</h3>
          <p className="text-sm text-muted-foreground">
            Detailed insights from your project performance data
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Task Status Distribution */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center justify-between text-base">
              <div className="flex items-center gap-2">
                <Target className="h-4 w-4" />
                Task Status Distribution
              </div>
              <div className="flex items-center gap-2">
                <Select value={statusProjectFilter} onValueChange={setStatusProjectFilter}>
                  <SelectTrigger className="w-40 h-8">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Projects</SelectItem>
                    {availableProjects.map((project) => (
                      <SelectItem key={project.id} value={project.id}>
                        {project.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Badge 
                  variant="outline" 
                  className={statusProjectFilter !== 'all' ? "text-xs bg-blue-50 text-blue-700 border-blue-200" : "text-xs bg-green-50 text-green-700 border-green-200"}
                >
                  {statusProjectFilter !== 'all' ? (
                    <div className="flex items-center gap-1">
                      <Filter className="h-3 w-3" />
                      Project
                    </div>
                  ) : (
                    "All Projects"
                  )}
                </Badge>
              </div>
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            {statusData.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2">
                  <ChartContainer config={chartConfig} className="h-36 w-full">
                    <PieChart margin={{ top: 5, right: 5, left: 5, bottom: 5 }}>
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
                      >
                        {statusData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                        <ChartTooltip 
                          content={({ active, payload }) => {
                            if (active && payload && payload.length) {
                              const data = payload[0].payload;
                              const total = data.value;
                              return (
                                <div className="bg-background border border-border rounded-lg p-3 shadow-md">
                                  <p className="font-medium">{data.name}</p>
                                  <p className="text-sm text-muted-foreground">
                                    {total} tasks
                                  </p>
                                </div>
                              );
                            }
                            return null;
                          }}
                        />
                      </PieChart>
                  </ChartContainer>
                </div>
                <div className="space-y-1">
                  <h4 className="font-medium text-sm text-muted-foreground mb-2">Status Breakdown</h4>
                  <div className="space-y-1">
                    {statusData.map((status, index) => (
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
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center justify-between text-base">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4" />
                Task Efficiency
              </div>
              <div className="flex items-center gap-2">
                <Select value={efficiencyProjectFilter} onValueChange={setEfficiencyProjectFilter}>
                  <SelectTrigger className="w-40 h-8">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Projects</SelectItem>
                    {availableProjects.map((project) => (
                      <SelectItem key={project.id} value={project.id}>
                        {project.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Badge 
                  variant="outline" 
                  className={efficiencyProjectFilter !== 'all' ? "text-xs bg-blue-50 text-blue-700 border-blue-200" : "text-xs bg-green-50 text-green-700 border-green-200"}
                >
                  {efficiencyProjectFilter !== 'all' ? (
                    <div className="flex items-center gap-1">
                      <Filter className="h-3 w-3" />
                      Project
                    </div>
                  ) : (
                    "All Projects"
                  )}
                </Badge>
              </div>
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            {efficiencyData.length > 0 ? (
              <ChartContainer config={chartConfig} className="h-36 w-full">
                <ScatterChart
                  data={efficiencyData}
                  margin={{ top: 5, right: 10, left: 20, bottom: 10 }}
                >
                    <XAxis 
                      type="number" 
                      dataKey="estimated" 
                      name="Estimated Hours"
                      tick={{ fontSize: 10 }}
                      tickLine={false}
                      axisLine={false}
                      height={25}
                    />
                    <YAxis 
                      type="number" 
                      dataKey="actual" 
                      name="Actual Hours"
                      tick={{ fontSize: 10 }}
                      tickLine={false}
                      axisLine={false}
                      width={30}
                    />
                    <ChartTooltip
                      cursor={{ strokeDasharray: '3 3' }}
                      content={({ active, payload }) => {
                        if (active && payload && payload.length) {
                          const data = payload[0].payload;
                          return (
                            <div className="bg-background border border-border rounded-lg p-3 shadow-md">
                              <p className="font-medium">{data.taskName}</p>
                              <p className="text-sm text-muted-foreground">{data.projectName}</p>
                               <p className="text-sm">
                                 Actual: {data.actual}h • Estimated: {data.estimated}h
                               </p>
                               <p className="text-sm text-muted-foreground">
                                 Efficiency: {data.efficiency}% • Variance: <span className={data.varianceHours >= 0 ? 'text-red-500' : 'text-green-500'}>
                                   {data.varianceHours >= 0 ? '+' : ''}{data.varianceHours}h
                                 </span>
                               </p>
                            </div>
                          );
                        }
                        return null;
                      }}
                    />
                    <Scatter 
                      dataKey="actual" 
                      fill="hsl(var(--chart-1))"
                      fillOpacity={0.6}
                    />
                </ScatterChart>
              </ChartContainer>
            ) : (
              <div className="text-center py-8 text-muted-foreground">
                No efficiency data available
              </div>
            )}
          </CardContent>
        </Card>

        {/* Project Efficiency Overview - Filtered */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center justify-between text-base">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4" />
                Project Efficiency
              </div>
              <div className="flex items-center gap-2">
                <Select value={projectFilter} onValueChange={setProjectFilter}>
                  <SelectTrigger className="w-40 h-8">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Projects</SelectItem>
                    {availableProjects.map((project) => (
                      <SelectItem key={project.id} value={project.name}>
                        {project.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Badge 
                  variant="outline" 
                  className={hasProjectFilter ? "text-xs bg-blue-50 text-blue-700 border-blue-200" : "text-xs"}
                >
                  {hasProjectFilter ? (
                    <div className="flex items-center gap-1">
                      <Filter className="h-3 w-3" />
                      Filtered
                    </div>
                  ) : (
                    "Global"
                  )}
                </Badge>
              </div>
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            {filteredProjectData.length > 0 ? (
              <ChartContainer config={chartConfig} className="h-36 w-full">
                <BarChart data={filteredProjectData.slice(0, 8)} margin={{ top: 5, right: 10, left: 10, bottom: 35 }}>
                    <XAxis 
                      dataKey="projectName"
                      tick={{ fontSize: 9 }}
                      tickLine={false}
                      axisLine={false}
                      angle={-45}
                      textAnchor="end"
                      height={40}
                    />
                    <YAxis 
                      tick={{ fontSize: 10 }}
                      tickLine={false}
                      axisLine={false}
                      width={30}
                    />
                    <ChartTooltip 
                      content={({ active, payload, label }) => {
                        if (active && payload && payload.length) {
                          const data = payload[0].payload;
                          return (
                            <div className="bg-background border border-border rounded-lg p-3 shadow-md">
                              <p className="font-medium">{label}</p>
                               <p className="text-sm">
                                 Actual: {data.actualHours}h • Estimated: {data.estimatedHours}h
                               </p>
                               <p className="text-sm text-muted-foreground">
                                 Efficiency: {data.efficiency}% • {data.taskCount} tasks
                               </p>
                               <p className="text-sm text-muted-foreground">
                                 Variance: <span className={data.varianceHours >= 0 ? 'text-red-500' : 'text-green-500'}>
                                   {data.varianceHours >= 0 ? '+' : ''}{data.varianceHours}h
                                 </span>
                               </p>
                            </div>
                          );
                        }
                        return null;
                      }}
                    />
                    <Bar dataKey="actualHours" radius={[4, 4, 0, 0]}>
                      {filteredProjectData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Bar>
                    <Bar dataKey="estimatedHours" fill="hsl(var(--chart-2))" radius={[4, 4, 0, 0]} opacity={0.6} />
                  </BarChart>
              </ChartContainer>
            ) : (
              <div className="text-center py-8 text-muted-foreground">
                No project efficiency data available
              </div>
            )}
          </CardContent>
        </Card>

        {/* Milestone Performance - Filtered */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center justify-between text-base">
              <div className="flex items-center gap-2">
                <Target className="h-4 w-4" />
                Milestone Performance
              </div>
              <div className="flex items-center gap-2">
                <Select value={milestoneFilter} onValueChange={setMilestoneFilter}>
                  <SelectTrigger className="w-40 h-8">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Projects</SelectItem>
                    {availableProjects.map((project) => (
                      <SelectItem key={project.id} value={project.name}>
                        {project.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Badge 
                  variant="outline" 
                  className={hasProjectFilter ? "text-xs bg-blue-50 text-blue-700 border-blue-200" : "text-xs"}
                >
                  {hasProjectFilter ? (
                    <div className="flex items-center gap-1">
                      <Filter className="h-3 w-3" />
                      Filtered
                    </div>
                  ) : (
                    "Global"
                  )}
                </Badge>
              </div>
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            {filteredMilestoneData.length > 0 ? (
              <ChartContainer config={chartConfig} className="h-36 w-full">
                <BarChart data={filteredMilestoneData.slice(0, 8)} margin={{ top: 5, right: 10, left: 10, bottom: 35 }}>
                    <XAxis 
                      dataKey="milestoneName" 
                      tick={{ fontSize: 9 }}
                      tickLine={false}
                      axisLine={false}
                      angle={-45}
                      textAnchor="end"
                      height={40}
                    />
                    <YAxis 
                      tick={{ fontSize: 10 }}
                      tickLine={false}
                      axisLine={false}
                      width={30}
                    />
                    <ChartTooltip 
                      content={({ active, payload, label }) => {
                        if (active && payload && payload.length) {
                          const data = payload[0].payload;
                          return (
                            <div className="bg-background border border-border rounded-lg p-3 shadow-md">
                              <p className="font-medium">{label}</p>
                              <p className="text-sm text-muted-foreground">{data.projectName}</p>
                               <p className="text-sm">
                                 Actual: {data.actualHours}h • Estimated: {data.estimatedHours}h
                               </p>
                               <p className="text-sm text-muted-foreground">
                                 Efficiency: {data.efficiency}% • {data.taskCount} tasks
                               </p>
                               <p className="text-sm text-muted-foreground">
                                 Variance: <span className={data.varianceHours >= 0 ? 'text-red-500' : 'text-green-500'}>
                                   {data.varianceHours >= 0 ? '+' : ''}{data.varianceHours}h
                                 </span>
                               </p>
                            </div>
                          );
                        }
                        return null;
                      }}
                    />
                    <Bar dataKey="actualHours" radius={[4, 4, 0, 0]}>
                      {filteredMilestoneData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.projectColor} />
                      ))}
                    </Bar>
                    <Bar dataKey="estimatedHours" fill="hsl(var(--chart-2))" radius={[4, 4, 0, 0]} opacity={0.6} />
                </BarChart>
              </ChartContainer>
            ) : (
              <div className="text-center py-8 text-muted-foreground">
                No milestone performance data available
              </div>
            )}
          </CardContent>
        </Card>
        {/* Milestone Variance Chart */}
        {data?.milestoneVariance && data.milestoneVariance.length > 0 && (
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center justify-between text-base">
                <div className="flex items-center gap-2">
                  <TrendingUp className="h-4 w-4" />
                  Variance by Milestone
                </div>
                <Badge 
                  variant="outline" 
                  className={hasProjectFilter ? "text-xs bg-blue-50 text-blue-700 border-blue-200" : "text-xs bg-green-50 text-green-700 border-green-200"}
                >
                  {hasProjectFilter ? (
                    <div className="flex items-center gap-1">
                      <Filter className="h-3 w-3" />
                      Filtered
                    </div>
                  ) : (
                    "All Projects"
                  )}
                </Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              <ChartContainer config={chartConfig} className="h-36 w-full">
                <BarChart 
                  data={data.milestoneVariance.slice(0, 8)} 
                  margin={{ top: 5, right: 10, left: 10, bottom: 35 }}
                >
                  <XAxis 
                    dataKey="milestoneName"
                    tick={{ fontSize: 9 }}
                    tickLine={false}
                    axisLine={false}
                    angle={-45}
                    textAnchor="end"
                    height={40}
                  />
                  <YAxis 
                    tick={{ fontSize: 10 }}
                    tickLine={false}
                    axisLine={false}
                    width={30}
                  />
                  <ChartTooltip 
                    content={({ active, payload, label }) => {
                      if (active && payload && payload.length) {
                        const data = payload[0].payload;
                        const isOverrun = data.varianceHours > 0;
                        return (
                          <div className="bg-background border border-border rounded-lg p-3 shadow-md">
                            <p className="font-medium">{label}</p>
                            <p className="text-sm text-muted-foreground">{data.projectName}</p>
                            <p className="text-sm">
                              Actual: {data.actualHours}h • Estimated: {data.estimatedHours}h
                            </p>
                            <p className="text-sm">
                              Variance: <span className={isOverrun ? 'text-red-500' : 'text-green-500'}>
                                {isOverrun ? '+' : ''}{data.varianceHours}h
                              </span>
                              {isOverrun ? ' (overrun)' : ' (ahead/on-time)'}
                            </p>
                          </div>
                        );
                      }
                      return null;
                    }}
                  />
                  <Bar 
                    dataKey="varianceHours" 
                    radius={[4, 4, 0, 0]}
                  >
                    {data.milestoneVariance.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.varianceHours >= 0 ? '#ef4444' : '#22c55e'} />
                    ))}
                  </Bar>
                </BarChart>
              </ChartContainer>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}