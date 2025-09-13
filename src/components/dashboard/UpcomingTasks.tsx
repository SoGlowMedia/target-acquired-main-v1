import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Link } from 'react-router-dom';
import { Calendar, Clock, Play, Plus, AlertTriangle, CheckSquare, Target } from 'lucide-react';
import { useGuardedQuery } from '@/lib/guardedQuery';
import { supabase } from '@/integrations/supabase/client';
import { format, isToday, isPast } from 'date-fns';
import { useEffect } from 'react';

export function UpcomingTasks() {
  const { data: tasks, isLoading, refetch } = useGuardedQuery(async () => {
    const { data, error } = await supabase
      .from('checklist_items')
      .select(`
        id,
        title,
        est_minutes,
        status,
        due_date,
        milestones (
          title,
          due_date,
          projects (
            title,
            color
          )
        )
      `)
      .eq('status', 'todo')
      .not('due_date', 'is', null)
      .order('due_date', { ascending: true })
      .limit(4);
    
    if (error) return [];
    return data || [];
  }, {
    refetchOnWindowFocus: true,
    deps: ['upcoming-tasks']
  });

  // Set up real-time updates for checklist items
  useEffect(() => {
    const channel = supabase
      .channel('checklist-items-updates')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'checklist_items'
        },
        () => {
          console.log('Checklist item updated, refreshing tasks...');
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
      <Card className="border-primary/20 shadow-elegant bg-gradient-subtle backdrop-blur-sm">
        <CardHeader className="pb-4">
          <CardTitle className="text-sm font-semibold flex items-center gap-3">
            <div className="p-2 rounded-full bg-gradient-primary">
              <CheckSquare className="h-4 w-4 text-white" />
            </div>
            <span className="bg-gradient-primary bg-clip-text text-transparent">Upcoming Tasks</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="animate-pulse flex items-start gap-4 pb-4">
              <div className="w-8 h-8 bg-muted/50 rounded-full shrink-0"></div>
              <div className="flex-1 space-y-2 pt-1">
                <div className="flex justify-between gap-3">
                  <div className="h-4 bg-muted/50 rounded w-2/3"></div>
                  <div className="w-12 h-5 bg-muted/30 rounded-full shrink-0"></div>
                </div>
                <div className="h-3 bg-muted/30 rounded w-1/2"></div>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    );
  }

  if (!tasks || !Array.isArray(tasks) || tasks.length === 0) {
    return (
      <Card className="border-primary/20 shadow-elegant bg-gradient-subtle backdrop-blur-sm overflow-hidden relative">
        <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-accent opacity-5 rounded-full blur-3xl"></div>
        <CardHeader className="pb-4 relative z-10">
          <CardTitle className="text-sm font-semibold flex items-center gap-3">
            <div className="p-2 rounded-full bg-gradient-primary">
              <CheckSquare className="h-4 w-4 text-white" />
            </div>
            <span className="bg-gradient-primary bg-clip-text text-transparent">Upcoming Tasks</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="text-center py-8 space-y-6 relative z-10">
          <div className="relative mx-auto w-20 h-20 flex items-center justify-center">
            <Calendar className="h-10 w-10 text-accent float" />
            <div className="absolute inset-0 rounded-full border-2 border-dashed border-accent/30 animate-spin" style={{ animationDuration: '5s' }}></div>
          </div>
          <div className="space-y-3">
            <h3 className="text-base font-semibold text-foreground">No upcoming tasks</h3>
            <p className="text-sm text-muted-foreground">Create your first task to get organized</p>
          </div>
          <Link to="/projects">
            <Button variant="outline" size="lg" className="micro-interaction hover:bg-accent/5 hover:border-accent/40">
              <Plus className="h-5 w-5 mr-2" />
              Create Task
            </Button>
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border-primary/20 shadow-elegant bg-gradient-subtle backdrop-blur-sm overflow-hidden relative">
      <div className="absolute top-0 left-0 w-24 h-24 bg-gradient-accent opacity-5 rounded-full blur-2xl"></div>
      <CardHeader className="pb-4 relative z-10">
        <CardTitle className="text-sm font-semibold flex items-center gap-3">
          <div className="p-2 rounded-full bg-gradient-primary">
            <CheckSquare className="h-4 w-4 text-white" />
          </div>
          <span className="bg-gradient-primary bg-clip-text text-transparent">Upcoming Tasks</span>
          <Badge variant="secondary" className="ml-auto text-xs bg-accent/10 text-accent border-accent/20">
            {tasks.length}
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2 relative z-10">
        {/* Timeline Container */}
        <div className="relative">
          {/* Timeline Line */}
          <div className="absolute left-4 top-0 bottom-0 w-0.5 bg-gradient-to-b from-primary/50 via-accent/30 to-transparent"></div>
          
          {Array.isArray(tasks) && tasks.map((task, index) => {
            const project = task.milestones?.projects;
            const taskDueDate = task.due_date || task.milestones?.due_date;
            const isOverdue = taskDueDate && isPast(new Date(taskDueDate)) && !isToday(new Date(taskDueDate));
            const isDueToday = taskDueDate && isToday(new Date(taskDueDate));
            
            return (
              <div 
                key={task.id} 
                className="relative flex items-start gap-4 pb-4"
                style={{ animationDelay: `${index * 0.1}s` }}
              >
                {/* Timeline Dot */}
                <div className={`relative z-10 w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                  isOverdue ? 'bg-destructive/20 ring-2 ring-destructive/30' :
                  isDueToday ? 'bg-warning/20 ring-2 ring-warning/30' :
                  'bg-primary/20 ring-2 ring-primary/30'
                }`}>
                  {isOverdue ? (
                    <AlertTriangle className="h-4 w-4 text-destructive" />
                  ) : isDueToday ? (
                    <Target className="h-4 w-4 text-warning" />
                  ) : (
                    <CheckSquare className="h-4 w-4 text-primary" />
                  )}
                </div>
                
                {/* Task Content */}
                <div className="flex-1 min-w-0 pt-1">
                  <div className="flex items-center justify-between gap-3 mb-1">
                    <span className="text-sm font-semibold text-foreground line-clamp-1">
                      {task.title}
                    </span>
                    {taskDueDate && (
                      <Badge 
                        variant="outline" 
                        className={`text-xs px-2 py-0.5 shrink-0 ${
                          isOverdue ? 'border-destructive/30 text-destructive bg-destructive/5' :
                          isDueToday ? 'border-warning/30 text-warning bg-warning/5' :
                          'border-primary/30 text-primary bg-primary/5'
                        }`}
                      >
                        {isOverdue && <AlertTriangle className="h-3 w-3 mr-1" />}
                        {isDueToday ? 'Today' : format(new Date(taskDueDate), 'MMM d')}
                      </Badge>
                    )}
                  </div>
                  
                  {(project || task.milestones?.title) && (
                    <p className="text-xs font-medium text-foreground/80 line-clamp-1 mb-1">
                      {project?.title}{project?.title && task.milestones?.title ? ' • ' : ''}{task.milestones?.title}
                    </p>
                  )}
                  
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      {task.est_minutes && (
                        <div className="flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          <span>{task.est_minutes}m</span>
                        </div>
                      )}
                    </div>
                    {project && (
                      <div 
                        className="w-2 h-2 rounded-full shrink-0" 
                        style={{ backgroundColor: project.color }}
                        title={project.title}
                      ></div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        
        <Link to="/projects">
          <Button 
            variant="outline" 
            size="sm" 
            className="w-full mt-4 micro-interaction hover:bg-accent/5 hover:border-accent/40 backdrop-blur-sm bg-white/5"
          >
            View All Tasks
          </Button>
        </Link>
      </CardContent>
    </Card>
  );
}