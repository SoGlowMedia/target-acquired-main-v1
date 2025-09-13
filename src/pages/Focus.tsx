import { useState } from 'react';
import { PomodoroControls } from '@/components/PomodoroControls';
import { ItemPomodoro } from '@/components/ItemPomodoro';
import { LiveCounters } from '@/components/LiveCounters';
import { ManualTimeDialog } from '@/components/ManualTimeDialog';
import { useTasksWithPerformance } from '@/hooks/useTasksWithPerformance';
import { useRealtimeSync } from '@/hooks/useRealtimeSync';
import { useAuth } from '@/contexts/AuthProvider';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { Link } from 'react-router-dom';
import { Timer, Plus } from 'lucide-react';
import { compareFocusTasks } from '@/lib/focusSort';

export default function Focus() {
  const { user, signOut } = useAuth();
  const { data: tasks, loading, error } = useTasksWithPerformance();
  const [manualTimeDialogOpen, setManualTimeDialogOpen] = useState(false);
  
  // Enable realtime sync for multi-user updates
  useRealtimeSync();

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Card>
          <CardContent className="p-6 text-center">
            <h1 className="text-2xl font-bold mb-4">Please sign in</h1>
            <p className="text-muted-foreground mb-6">You need to be authenticated to use the focus timer.</p>
            <Link to="/auth">
              <Button>Go to Sign In</Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-8">
      <PageHeader 
        icon={Timer}
        title="Focus Session"
        description="Start focused work sessions and track your productivity"
      />

      <div className="max-w-4xl mx-auto space-y-8">
        {/* Live counters */}
        <LiveCounters />

        {/* Big timer controls */}
        <div className="flex justify-center">
          <PomodoroControls />
        </div>

        {/* Manual time logging */}
        <div className="flex justify-center">
          <Button 
            variant="outline" 
            onClick={() => setManualTimeDialogOpen(true)}
            className="flex items-center gap-2"
          >
            <Plus className="h-4 w-4" />
            Log Manual Time
          </Button>
        </div>

        {/* Task list */}
        <div className="space-y-4 motion-safe:animate-fade-in">
          <h2 className="text-xl font-semibold">Available Tasks</h2>
          {loading ? (
            <div className="text-center py-8 text-muted-foreground">
              Loading tasks...
            </div>
          ) : error ? (
            <Card>
              <CardContent className="p-6 text-center">
                <p className="text-destructive">
                  Failed to load tasks. Please try again.
                </p>
              </CardContent>
            </Card>
          ) : !tasks || tasks.length === 0 ? (
            <Card>
              <CardContent className="p-6 text-center">
                <p className="text-muted-foreground">
                  No tasks available. Create some projects and tasks to get started!
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {tasks
                .filter(task => task.status !== 'done')
                .sort(compareFocusTasks)
                .map((task) => (
                <ItemPomodoro
                  key={task.checklist_id}
                  projectId={task.project_id || ''}
                  milestoneId={task.milestone_id}
                  checklistId={task.checklist_id}
                  taskTitle={task.task_title || ''}
                  projectTitle={task.project_title || ''}
                  milestoneTitle={task.milestone_title}
                  projectColor={task.project_color}
                  estMinutes={task.est_minutes}
                  performance={task.performance}
                  status={task.status}
                  priority={task.priority}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Manual Time Dialog */}
      <ManualTimeDialog 
        open={manualTimeDialogOpen} 
        onOpenChange={setManualTimeDialogOpen} 
      />
    </div>
  );
}