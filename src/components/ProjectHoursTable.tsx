import { useState } from 'react';
import { useGuardedQuery } from '@/lib/guardedQuery';
import { supabase } from '@/integrations/supabase/client';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,  
  TableRow,
} from '@/components/ui/table';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Progress } from '@/components/ui/progress';
import { Search, Eye, EyeOff, Filter, TableIcon } from 'lucide-react';
import { minutesToHours, formatDateFull } from '@/lib/utils';
import { 
  calculatePerformanceMetrics, 
  getStatusBadgeVariant, 
  getStatusBadgeClassName,
  formatProjectedDate,
  type TaskStatus,
  type PerformanceMetrics 
} from '@/lib/performanceUtils';

interface ProjectHoursData {
  project_id: string;
  project_title: string;
  project_color: string;
  project_due_date: string | null;
  milestones: {
    milestone_id: string;
    milestone_title: string;
    milestone_due_date: string | null;
      checklists: {
        checklist_id: string;
        checklist_title: string;
        actual_minutes: number;
        estimated_minutes: number | null;
        session_count: number;
        first_session_date: string | null;
        status: string;
        assigned_due_date: string | null;
        performance: PerformanceMetrics;
      }[];
    total_actual: number;
    total_estimated: number;
  }[];
  project_total_actual: number;
  project_total_estimated: number;
}

interface ProjectHoursTableProps {
  dateRange?: { from: string; to: string };
  projectIds?: string[];
}

export function ProjectHoursTable({ dateRange, projectIds = [] }: ProjectHoursTableProps = {}) {
  
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [showDebug, setShowDebug] = useState(false);

  // Main analytics query
  const { data: projectHours, loading } = useGuardedQuery(async () => {
    // Build checklist items query with project filter
    let tasksQuery = supabase
      .from('checklist_items')
      .select(`
        id,
        title,
        status,
        est_minutes,
        start_date,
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
    if (projectIds && projectIds.length > 0) {
      tasksQuery = tasksQuery.in('milestones.projects.id', projectIds);
    }
    
    const { data: allTasks, error: tasksError } = await tasksQuery;
    if (tasksError) throw tasksError;

    // Build focus sessions query with date and project filters
    let sessionsQuery = supabase
      .from('focus_sessions')
      .select(`
        checklist_item_id,
        duration_minutes,
        started_at
      `)
      .eq('kind', 'work')
      .not('ended_at', 'is', null);

    // Apply date filter if specified
    if (dateRange) {
      sessionsQuery = sessionsQuery
        .gte('started_at', dateRange.from)
        .lte('started_at', dateRange.to);
    }

    const { data: sessions, error: sessionsError } = await sessionsQuery;
    if (sessionsError) throw sessionsError;

    // Group sessions by checklist_id
    const sessionsByChecklist = new Map<string, { 
      actual_minutes: number; 
      session_count: number; 
      first_session_date: string | null; 
    }>();

    sessions?.forEach(session => {
      const checklistId = session.checklist_item_id;
      if (!checklistId) return;

      const existing = sessionsByChecklist.get(checklistId) || {
        actual_minutes: 0,
        session_count: 0,
        first_session_date: null
      };

      existing.actual_minutes += session.duration_minutes || 0;
      existing.session_count += 1;
      
      // Track first session date
      if (!existing.first_session_date || session.started_at < existing.first_session_date) {
        existing.first_session_date = session.started_at;
      }

      sessionsByChecklist.set(checklistId, existing);
    });

    // Group and aggregate data by project
    const projectMap = new Map<string, ProjectHoursData>();
    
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
          project_due_date: task.milestones.projects.due_date,
          milestones: [],
          project_total_actual: 0,
          project_total_estimated: 0,
        });
      }
      
      const project = projectMap.get(projectId)!;
      let milestone = project.milestones.find(m => m.milestone_id === milestoneId);
      
      if (!milestone) {
        milestone = {
          milestone_id: milestoneId,
          milestone_title: task.milestones?.title || 'No milestone',
          milestone_due_date: task.milestones?.due_date,
          checklists: [],
          total_actual: 0,
          total_estimated: 0,
        };
        project.milestones.push(milestone);
      }
      
      // Get session data for this checklist
      const sessionData = sessionsByChecklist.get(checklistId) || {
        actual_minutes: 0,
        session_count: 0,
        first_session_date: null
      };

      // Calculate performance metrics
      const performance = calculatePerformanceMetrics(
        sessionData.actual_minutes,
        task.est_minutes,
        task.due_date,
        milestone.milestone_due_date,
        project.project_due_date,
        sessionData.first_session_date,
        task.status as 'todo' | 'doing' | 'done'
      );
      
      const checklist = {
        checklist_id: checklistId,
        checklist_title: task.title || 'Unknown task',
        actual_minutes: sessionData.actual_minutes,
        estimated_minutes: task.est_minutes || null,
        status: task.status || 'todo',
        session_count: sessionData.session_count,
        first_session_date: sessionData.first_session_date,
        assigned_due_date: getAssignedDueDate(task.due_date, milestone.milestone_due_date, project.project_due_date),
        performance,
      };
      
      milestone.checklists.push(checklist);
      
      // Add to totals
      milestone.total_actual += sessionData.actual_minutes;
      project.project_total_actual += sessionData.actual_minutes;
      
      if (task.est_minutes) {
        milestone.total_estimated += task.est_minutes;
        project.project_total_estimated += task.est_minutes;
      }
    });

    // Sort projects by total hours (highest first)
    const sortedProjects = Array.from(projectMap.values())
      .sort((a, b) => b.project_total_actual - a.project_total_actual);

    // Sort milestones and tasks within each project by due date
    sortedProjects.forEach(project => {
      // Sort milestones by due date (nearest due date first, null dates last)
      project.milestones.sort((a, b) => {
        const aDate = a.milestone_due_date;
        const bDate = b.milestone_due_date;
        
        if (!aDate && !bDate) return 0;
        if (!aDate) return 1; // null dates go last
        if (!bDate) return -1; // null dates go last
        
        return new Date(aDate).getTime() - new Date(bDate).getTime();
      });

      // Sort tasks within each milestone by assigned due date (nearest first)
      project.milestones.forEach(milestone => {
        milestone.checklists.sort((a, b) => {
          const aDate = a.assigned_due_date;
          const bDate = b.assigned_due_date;
          
          if (!aDate && !bDate) return 0;
          if (!aDate) return 1; // null dates go last
          if (!bDate) return -1; // null dates go last
          
          return new Date(aDate).getTime() - new Date(bDate).getTime();
        });
      });
    });

    return sortedProjects;
  }, ['project-hours-analytics', dateRange, projectIds]);

  // Debug query for raw rows
  const { data: debugData } = useGuardedQuery(async () => {
    if (!showDebug) return [];
    
    const { data, error } = await supabase
      .from('focus_sessions')
      .select(`
        id,
        started_at,
        ended_at,
        duration_minutes,
        kind,
        projects(title),
        milestones(title),
        checklist_items(title)
      `)
      .eq('kind', 'work')
      .not('ended_at', 'is', null)
      .order('started_at', { ascending: false })
      .limit(20);

    if (error) throw error;
    return data;
  }, ['debug-sessions', showDebug]);

  const formatHours = (minutes: number) => {
    return `${minutesToHours(minutes)}h`;
  };

  const getAssignedDueDate = (
    checklistDueDate: string | null, 
    milestoneDueDate: string | null, 
    projectDueDate: string | null
  ): string | null => {
    return checklistDueDate || milestoneDueDate || projectDueDate;
  };

  const getVarianceColor = (actual: number, estimated: number | null) => {
    if (!estimated) return 'text-muted-foreground';
    const ratio = actual / estimated;
    if (ratio > 1.2) return 'text-red-600';
    if (ratio < 0.8) return 'text-green-600';
    return 'text-muted-foreground';
  };

  // Filter projects
  const filteredProjects = projectHours?.filter(project => {
    // Filter by status
    if (statusFilter === 'all') return true;
    
    // Check if any checklist in the project matches the status filter
    const hasMatchingStatus = project.milestones.some(milestone =>
      milestone.checklists.some(checklist => checklist.performance.status === statusFilter)
    );
    
    return hasMatchingStatus;
  }) || [];

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Project Hours Analytics</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-8 text-muted-foreground">
            Loading analytics data...
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between">
            Project Hours Analytics
            {projectIds && projectIds.length > 0 && (
              <Badge variant="outline" className="text-xs">
                {projectIds.length} project{projectIds.length > 1 ? 's' : ''} selected
              </Badge>
            )}
          </CardTitle>
          <div className="flex items-center gap-4 flex-wrap">
            <div className="flex items-center gap-2">
              <Filter className="h-4 w-4 text-muted-foreground" />
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-32">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="ahead">Ahead</SelectItem>
                  <SelectItem value="on-track">On Track</SelectItem>
                  <SelectItem value="at-risk">At Risk</SelectItem>
                  <SelectItem value="overrun">Overrun</SelectItem>
                  <SelectItem value="done">Done</SelectItem>
                  <SelectItem value="unknown">Unknown</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center space-x-2">
              <Switch
                id="debug-mode"
                checked={showDebug}
                onCheckedChange={setShowDebug}
              />
              <Label htmlFor="debug-mode" className="text-sm">
                Debug Mode
              </Label>
              {showDebug ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
            </div>
          </div>
        </CardHeader>
      </Card>

      {filteredProjects.length === 0 ? (
        <Card>
          <CardContent className="py-12">
            <div className="text-center space-y-4">
              <div className="mx-auto w-12 h-12 bg-muted rounded-full flex items-center justify-center">
                <TableIcon className="h-6 w-6 text-muted-foreground" />
              </div>
              <div className="space-y-2">
                <h3 className="text-lg font-medium">No project data found</h3>
                <p className="text-sm text-muted-foreground max-w-sm mx-auto">
                  {projectIds && projectIds.length > 0 
                    ? "No tasks or sessions found for the selected projects and time range."
                    : "No tasks or sessions found for the selected time range."
                  }
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      ) : (
        filteredProjects.map((project) => {
          // Filter milestones that have at least one matching checklist
          const visibleMilestones = project.milestones.filter(milestone => {
            const visibleChecklists = milestone.checklists.filter(checklist => 
              statusFilter === 'all' || checklist.performance.status === statusFilter
            );
            return visibleChecklists.length > 0;
          });
          
          // Don't show project if no milestones have matching checklists
          if (visibleMilestones.length === 0) {
            return null;
          }
          
          return (
            <Card key={project.project_id}>
              <CardHeader>
                <div className="flex items-center gap-3">
                  <div 
                    className="w-4 h-4 rounded-full" 
                    style={{ backgroundColor: project.project_color }}
                  />
                  <CardTitle className="text-lg">{project.project_title}</CardTitle>
                  <Badge variant="outline">
                    {formatHours(project.project_total_actual)}
                    {project.project_total_estimated > 0 && 
                      ` / ${formatHours(project.project_total_estimated)} est`
                    }
                  </Badge>
                </div>
              </CardHeader>
              <CardContent>
                <div className="space-y-6">
                  {visibleMilestones.map((milestone) => {
                    // Filter checklists based on status filter
                    const visibleChecklists = milestone.checklists.filter(checklist => 
                      statusFilter === 'all' || checklist.performance.status === statusFilter
                    );
                    
                    return (
                      <div key={milestone.milestone_id}>
                        <div className="flex items-center justify-between mb-3">
                          <h4 className="font-medium">{milestone.milestone_title}</h4>
                          <Badge variant="secondary">
                            {formatHours(milestone.total_actual)}
                            {milestone.total_estimated > 0 && 
                              ` / ${formatHours(milestone.total_estimated)} est`
                            }
                          </Badge>
                        </div>
                        
                        <Table>
                          <TableHeader>
                            <TableRow className="text-xs">
                              <TableHead>Task</TableHead>
                              <TableHead className="text-right">Status</TableHead>
                              <TableHead className="text-right">Due Date</TableHead>
                              <TableHead className="text-right">Progress</TableHead>
                              <TableHead className="text-right">Actual</TableHead>
                              <TableHead className="text-right">Estimate</TableHead>
                              <TableHead className="text-right">Projected</TableHead>
                              <TableHead className="text-right">Sessions</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {visibleChecklists.map((checklist) => (
                          <TableRow key={checklist.checklist_id} className="text-sm">
                            <TableCell className="font-medium">
                              {checklist.checklist_title}
                            </TableCell>
                            <TableCell className="text-right">
                              <Badge 
                                variant={getStatusBadgeVariant(checklist.performance.status)}
                                className={`text-xs ${getStatusBadgeClassName(checklist.performance.status)}`}
                              >
                                {checklist.performance.statusLabel}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-right font-mono text-xs">
                              {checklist.assigned_due_date ? (
                                formatDateFull(checklist.assigned_due_date)
                              ) : (
                                <span className="text-muted-foreground">--</span>
                              )}
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="flex items-center gap-2 justify-end">
                                <div className="w-16">
                                  <Progress 
                                    value={checklist.performance.progressPercent} 
                                    className="h-2"
                                  />
                                </div>
                                <span className="text-xs font-mono w-8">
                                  {Math.round(checklist.performance.progressPercent)}%
                                </span>
                              </div>
                            </TableCell>
                            <TableCell className="text-right font-mono">
                              {formatHours(checklist.actual_minutes)}
                            </TableCell>
                            <TableCell className="text-right font-mono text-muted-foreground">
                              {checklist.estimated_minutes ? 
                                formatHours(checklist.estimated_minutes) : 
                                '--'
                              }
                            </TableCell>
                            <TableCell className="text-right font-mono text-xs">
                              {formatProjectedDate(checklist.performance.projectedCompletion)}
                              {checklist.performance.daysRemaining !== null && (
                                <div className="text-muted-foreground">
                                  {checklist.performance.daysRemaining}d left
                                </div>
                              )}
                            </TableCell>
                            <TableCell className="text-right">
                              <Badge variant="outline" className="text-xs">
                                {checklist.session_count}
                              </Badge>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                         </Table>
                       </div>
                     );
                   })}
                 </div>
               </CardContent>
             </Card>
           );
         }).filter(Boolean)
      )}

      {showDebug && debugData && (
        <Card>
          <CardHeader>
            <CardTitle>Debug: Last 20 Raw Sessions</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Started</TableHead>
                  <TableHead>Duration</TableHead>
                  <TableHead>Project</TableHead>
                  <TableHead>Milestone</TableHead>
                  <TableHead>Task</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {debugData.map((session: any) => (
                  <TableRow key={session.id}>
                    <TableCell className="font-mono text-xs">
                      {new Date(session.started_at).toLocaleString()}
                    </TableCell>
                    <TableCell className="font-mono">
                      {session.duration_minutes}m
                    </TableCell>
                    <TableCell>{session.projects?.title || 'Unknown'}</TableCell>
                    <TableCell>{session.milestones?.title || 'Unknown'}</TableCell>
                    <TableCell>{session.checklist_items?.title || 'Unknown'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
      
      {/* Debug: Status Classifications */}
      {showDebug && (
        <Card className="mt-4">
          <CardHeader>
            <CardTitle className="text-sm">Debug: Status Classifications ({statusFilter} filter)</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-xs">Task</TableHead>
                  <TableHead className="text-xs">DB Status</TableHead>
                  <TableHead className="text-xs">Completed At</TableHead>
                  <TableHead className="text-xs">Performance Status</TableHead>
                  <TableHead className="text-xs">Actual/Est Hours</TableHead>
                  <TableHead className="text-xs">Progress %</TableHead>
                  <TableHead className="text-xs">Shown in Filter?</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {projectHours?.flatMap(project =>
                  project.milestones.flatMap(milestone =>
                    milestone.checklists.map(checklist => {
                      const isShownInFilter = statusFilter === 'all' || checklist.performance.status === statusFilter;
                      return (
                        <TableRow key={checklist.checklist_id} className={isShownInFilter ? '' : 'opacity-50'}>
                          <TableCell className="text-xs">{checklist.checklist_title}</TableCell>
                          <TableCell className="text-xs font-mono">{checklist.status}</TableCell>
                           <TableCell className="text-xs font-mono">
                             --
                           </TableCell>
                           <TableCell className="text-xs">
                             <Badge className={`text-xs ${getStatusBadgeClassName(checklist.performance.status)}`}>
                               {checklist.performance.status} ({checklist.performance.statusLabel})
                             </Badge>
                           </TableCell>
                           <TableCell className="text-xs font-mono">
                             {minutesToHours(checklist.actual_minutes)}h / {checklist.estimated_minutes ? minutesToHours(checklist.estimated_minutes) : '0'}h
                           </TableCell>
                          <TableCell className="text-xs font-mono">
                            {checklist.performance.progressPercent.toFixed(0)}%
                          </TableCell>
                          <TableCell className="text-xs font-mono">
                            {isShownInFilter ? '✓ YES' : '✗ NO'}
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )
                ) || []}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}