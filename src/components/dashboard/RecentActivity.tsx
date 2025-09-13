import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Link } from 'react-router-dom';
import { Activity, Clock, CheckCircle, Timer, Play } from 'lucide-react';
import { useGuardedQuery } from '@/lib/guardedQuery';
import { supabase } from '@/integrations/supabase/client';
import { formatDistanceToNow } from 'date-fns';
import { useEffect } from 'react';

export function RecentActivity() {
  const { data: activities, isLoading, refetch } = useGuardedQuery(async () => {
    const { data, error } = await supabase
      .from('focus_sessions')
      .select(`
        id,
        duration_minutes,
        started_at,
        ended_at,
        kind,
        checklist_items (
          title,
          milestones (
            title,
            projects (
              title,
              color
            )
          )
        )
      `)
      .not('ended_at', 'is', null)
      .order('started_at', { ascending: false })
      .limit(4);
    
    if (error) return [];
    return data || [];
  }, {
    refetchOnWindowFocus: true,
    deps: ['recent-activity']
  });

  // Set up real-time updates for focus sessions
  useEffect(() => {
    const channel = supabase
      .channel('recent-activity-updates')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'focus_sessions'
        },
        () => {
          console.log('Focus session updated, refreshing recent activity...');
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
            <div className="p-2 rounded-full bg-gradient-accent">
              <Activity className="h-4 w-4 text-white" />
            </div>
            <span className="bg-gradient-accent bg-clip-text text-transparent">Recent Activity</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="animate-pulse flex items-center gap-3 p-3 rounded-lg bg-white/5">
              <div className="w-8 h-8 bg-muted/50 rounded-full shrink-0"></div>
              <div className="flex-1 space-y-2">
                <div className="h-4 bg-muted/50 rounded w-2/3"></div>
                <div className="h-3 bg-muted/30 rounded w-1/3"></div>
              </div>
              <div className="w-10 h-5 bg-muted/30 rounded-full shrink-0"></div>
            </div>
          ))}
        </CardContent>
      </Card>
    );
  }

  if (!activities || !Array.isArray(activities) || activities.length === 0) {
    return (
      <Card className="border-primary/20 shadow-elegant bg-gradient-subtle backdrop-blur-sm overflow-hidden relative">
        <div className="absolute top-0 left-0 w-32 h-32 bg-gradient-info opacity-5 rounded-full blur-3xl"></div>
        <CardHeader className="pb-4 relative z-10">
          <CardTitle className="text-sm font-semibold flex items-center gap-3">
            <div className="p-2 rounded-full bg-gradient-accent">
              <Activity className="h-4 w-4 text-white" />
            </div>
            <span className="bg-gradient-accent bg-clip-text text-transparent">Recent Activity</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="text-center py-8 space-y-6 relative z-10">
          <div className="relative mx-auto w-20 h-20 flex items-center justify-center">
            <Timer className="h-10 w-10 text-info float" />
            <div className="absolute inset-0 rounded-full border-2 border-dashed border-info/30 animate-spin" style={{ animationDuration: '4s' }}></div>
          </div>
          <div className="space-y-3">
            <h3 className="text-base font-semibold text-foreground">No activity yet</h3>
            <p className="text-sm text-muted-foreground">Start your first focus session</p>
          </div>
          <Link to="/focus">
            <Button variant="outline" size="lg" className="micro-interaction hover:bg-info/5 hover:border-info/40">
              <Play className="h-5 w-5 mr-2" />
              Start First Session
            </Button>
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border-primary/20 shadow-elegant bg-gradient-subtle backdrop-blur-sm overflow-hidden relative">
      <div className="absolute top-0 right-0 w-24 h-24 bg-gradient-info opacity-5 rounded-full blur-2xl"></div>
      <CardHeader className="pb-4 relative z-10">
        <CardTitle className="text-sm font-semibold flex items-center gap-3">
          <div className="p-2 rounded-full bg-gradient-accent">
            <Activity className="h-4 w-4 text-white" />
          </div>
          <span className="bg-gradient-accent bg-clip-text text-transparent">Recent Activity</span>
          <Badge variant="secondary" className="ml-auto text-xs bg-info/10 text-info border-info/20">
            {activities.length}
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2 relative z-10">
        {/* Timeline Container */}
        <div className="relative">
          {/* Timeline Line */}
          <div className="absolute left-4 top-0 bottom-0 w-0.5 bg-gradient-to-b from-success/50 via-info/30 to-transparent"></div>
          
          {Array.isArray(activities) && activities.map((activity, index) => {
            const isWorkSession = activity.kind === 'work';
            const project = activity.checklist_items?.milestones?.projects;
            const task = activity.checklist_items;
            
            return (
              <div 
                key={activity.id} 
                className="relative flex items-start gap-4 pb-4"
                style={{ animationDelay: `${index * 0.1}s` }}
              >
                {/* Timeline Dot */}
                <div className={`relative z-10 w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                  isWorkSession ? 'bg-success/20 ring-2 ring-success/30' : 'bg-info/20 ring-2 ring-info/30'
                }`}>
                  {isWorkSession ? (
                    <CheckCircle className="h-4 w-4 text-success" />
                  ) : (
                    <Clock className="h-4 w-4 text-info" />
                  )}
                </div>
                
                {/* Activity Content */}
                <div className="flex-1 min-w-0 pt-1">
                  <div className="flex items-center justify-between gap-3 mb-1">
                    <span className="text-sm font-semibold text-foreground">
                      {isWorkSession ? 'Focus session' : 'Break taken'}
                    </span>
                    <Badge 
                      variant="outline" 
                      className={`text-xs px-2 py-0.5 shrink-0 ${
                        isWorkSession ? 'border-success/30 text-success bg-success/5' : 'border-info/30 text-info bg-info/5'
                      }`}
                    >
                      {activity.duration_minutes}m
                    </Badge>
                  </div>
                  
                  {task && (
                    <p className="text-xs font-medium text-foreground/80 line-clamp-1 mb-1">
                      {task.title}
                    </p>
                  )}
                  
                  <div className="flex items-center justify-between">
                    <p className="text-xs text-muted-foreground">
                      {formatDistanceToNow(new Date(activity.started_at), { addSuffix: true })}
                    </p>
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
        
        <Link to="/analytics">
          <Button 
            variant="outline" 
            size="sm" 
            className="w-full mt-4 micro-interaction hover:bg-info/5 hover:border-info/40 backdrop-blur-sm bg-white/5"
          >
            View All Activity
          </Button>
        </Link>
      </CardContent>
    </Card>
  );
}