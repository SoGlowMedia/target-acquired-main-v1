import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Link } from 'react-router-dom';
import { Play, ArrowRight, BookOpen, Target, Clock } from 'lucide-react';
import { format, isToday, isPast } from 'date-fns';
import { useGuardedQuery } from '@/lib/guardedQuery';
import { supabase } from '@/integrations/supabase/client';

export function ContinueWorkSection() {
  const { data: recentWork, isLoading } = useGuardedQuery(async () => {
    // Get the most recently timer-activated task (most recent focus session)
    const { data: recentSession, error } = await supabase
      .from('focus_sessions')
      .select(`
        checklist_item_id,
        started_at,
        checklist_items (
          id,
          title,
          status,
          milestone_id,
          milestones (
            title,
            project_id,
            projects (
              title,
              color
            )
          )
        )
      `)
      .eq('kind', 'work')
      .not('checklist_item_id', 'is', null)
      .order('started_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    
    if (error) {
      console.error('Error fetching recent work session:', error);
    }
    
    // If we found a recent session with a task, always return it (regardless of status)
    if (recentSession && recentSession.checklist_items) {
      return {
        checklist_items: recentSession.checklist_items,
        last_worked_at: recentSession.started_at
      };
    }
    
    // Fallback: get any incomplete task
    const { data: fallbackTask } = await supabase
      .from('checklist_items')
      .select(`
        id,
        title,
        status,
        milestone_id,
        milestones (
          title,
          project_id,
          projects (
            title,
            color
          )
        )
      `)
      .eq('status', 'todo')
      .order('milestone_id')
      .limit(1)
      .maybeSingle();
    
    if (fallbackTask) {
      return {
        checklist_items: fallbackTask,
        last_worked_at: null
      };
    }
    
    return null;
  }, {
    deps: ['continue-work-section']
  });

  if (isLoading) {
    return (
      <Card className="border-primary/20 shadow-elegant bg-gradient-subtle backdrop-blur-sm card-hover">
        <CardHeader className="pb-4">
          <CardTitle className="text-sm font-semibold flex items-center gap-3">
            <div className="p-2 rounded-full bg-gradient-primary">
              <Target className="h-4 w-4 text-white" />
            </div>
            <span className="bg-gradient-primary bg-clip-text text-transparent">Continue Work</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="animate-pulse space-y-4">
            <div className="flex items-center gap-3">
              <div className="h-6 w-16 bg-muted/50 rounded-full"></div>
            </div>
            <div className="space-y-3">
              <div className="h-5 bg-muted/50 rounded-lg w-3/4"></div>
              <div className="h-4 bg-muted/30 rounded-lg w-1/2"></div>
            </div>
            <div className="h-10 bg-muted/50 rounded-xl w-full"></div>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!recentWork) {
    return (
      <Card className="border-primary/20 shadow-elegant bg-gradient-subtle backdrop-blur-sm card-hover overflow-hidden relative">
        <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-primary opacity-5 rounded-full blur-2xl"></div>
        <CardHeader className="pb-4 relative z-10">
          <CardTitle className="text-sm font-semibold flex items-center gap-3">
            <div className="p-2 rounded-full bg-gradient-primary">
              <Target className="h-4 w-4 text-white" />
            </div>
            <span className="bg-gradient-primary bg-clip-text text-transparent">Continue Work</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="text-center py-8 space-y-6 relative z-10">
          <div className="relative mx-auto w-20 h-20 flex items-center justify-center">
            <BookOpen className="h-10 w-10 text-primary float" />
            <div className="absolute inset-0 rounded-full border-2 border-dashed border-primary/30 animate-spin" style={{ animationDuration: '6s' }}></div>
          </div>
          <div className="space-y-3">
            <h3 className="text-base font-semibold text-foreground">Ready for your first focus session?</h3>
            <p className="text-sm text-muted-foreground">Start building your productivity streak and unlock your potential</p>
          </div>
          <Link to="/focus">
            <Button size="lg" className="bg-gradient-brand text-white hover:shadow-primary micro-interaction px-8 py-3">
              <Play className="h-5 w-5 mr-2" />
              Start Focus Session
            </Button>
          </Link>
        </CardContent>
      </Card>
    );
  }

  const project = recentWork.checklist_items?.milestones?.projects;
  const milestone = recentWork.checklist_items?.milestones;
  const task = recentWork.checklist_items;

  return (
    <Card className="border-primary/20 shadow-elegant bg-gradient-subtle backdrop-blur-sm card-hover overflow-hidden relative">
      <div className="absolute top-0 right-0 w-24 h-24 bg-gradient-accent opacity-10 rounded-full blur-xl"></div>
      <CardHeader className="pb-4 relative z-10">
        <CardTitle className="text-sm font-semibold flex items-center gap-3">
          <div className="p-2 rounded-full bg-gradient-primary">
            <Target className="h-4 w-4 text-white" />
          </div>
          <span className="bg-gradient-primary bg-clip-text text-transparent">Continue Work</span>
          <div className="h-2 w-2 bg-accent rounded-full animate-pulse ml-auto"></div>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-6 relative z-10">
        <div className="space-y-4">
          {project && (
            <Badge 
              variant="secondary" 
              className="text-xs px-4 py-2 micro-interaction border"
              style={{
                backgroundColor: `${project.color}10`,
                color: project.color,
                borderColor: `${project.color}25`
              }}
            >
              <div className="w-2 h-2 rounded-full mr-2" style={{ backgroundColor: project.color }}></div>
              {project.title}
            </Badge>
          )}
          
          <div className="space-y-3">
            {milestone && (
              <div className="flex items-center gap-2">
                <div className="h-1.5 w-1.5 bg-primary rounded-full"></div>
                <p className="text-xs text-muted-foreground font-medium">
                  {milestone.title}
                </p>
              </div>
            )}
            <h3 className="text-base font-semibold text-foreground line-clamp-2 leading-relaxed">
              {task?.title || 'Untitled task'}
            </h3>
          </div>
          
          <div className="flex items-center gap-2 text-xs text-muted-foreground bg-muted/30 rounded-lg p-3">
            <Clock className="h-4 w-4" />
            <span>
              {recentWork.last_worked_at 
                ? `Last worked on ${format(new Date(recentWork.last_worked_at), 'MMM d')}`
                : 'Ready to start working'
              }
            </span>
          </div>
        </div>
        
        <Link to="/focus">
          <Button size="lg" className="w-full bg-gradient-brand text-white hover:shadow-primary micro-interaction py-3">
            <Play className="h-5 w-5 mr-2" />
            Resume Work Session
            <ArrowRight className="h-4 w-4 ml-auto" />
          </Button>
        </Link>
      </CardContent>
    </Card>
  );
}