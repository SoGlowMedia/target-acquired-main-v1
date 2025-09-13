import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Clock, Search } from 'lucide-react';
import { useTasksWithPerformance, type TaskRowWithPerformance } from '@/hooks/useTasksWithPerformance';
import { logManualWorkTime } from '@/lib/timerService';
import { useToast } from '@/hooks/use-toast';
import { useQueryClient } from '@tanstack/react-query';

interface ManualTimeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ManualTimeDialog({ open, onOpenChange }: ManualTimeDialogProps) {
  const [selectedTask, setSelectedTask] = useState<TaskRowWithPerformance | null>(null);
  const [minutes, setMinutes] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [isLogging, setIsLogging] = useState(false);
  
  const { data: tasks, loading } = useTasksWithPerformance();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const filteredTasks = tasks?.filter(task => 
    task.status !== 'done' &&
    (task.task_title?.toLowerCase().includes(searchTerm.toLowerCase()) ||
     task.project_title?.toLowerCase().includes(searchTerm.toLowerCase()) ||
     task.milestone_title?.toLowerCase().includes(searchTerm.toLowerCase()))
  ) || [];

  const projectGroups = filteredTasks.reduce((groups, task) => {
    const key = task.project_title || 'Unknown Project';
    if (!groups[key]) groups[key] = [];
    groups[key].push(task);
    return groups;
  }, {} as Record<string, TaskRowWithPerformance[]>);

  const handleSubmit = async () => {
    if (!selectedTask || !minutes) {
      toast({
        title: "Missing information",
        description: "Please select a task and enter the time spent.",
        variant: "destructive",
      });
      return;
    }

    const minutesNum = parseInt(minutes);
    if (isNaN(minutesNum) || minutesNum <= 0) {
      toast({
        title: "Invalid time",
        description: "Please enter a valid number of minutes.",
        variant: "destructive",
      });
      return;
    }

    setIsLogging(true);
    try {
      await logManualWorkTime(
        selectedTask.project_id || '',
        selectedTask.milestone_id,
        selectedTask.checklist_id,
        minutesNum
      );

      // Invalidate relevant queries to refresh data
      queryClient.invalidateQueries({ queryKey: ['tasks-with-performance'] });
      queryClient.invalidateQueries({ queryKey: ['tasks-list'] });

      toast({
        title: "Time logged successfully",
        description: `${minutesNum} minutes logged for "${selectedTask.task_title}"`,
      });

      // Reset form and close dialog
      setSelectedTask(null);
      setMinutes('');
      setSearchTerm('');
      onOpenChange(false);
    } catch (error) {
      console.error('Error logging manual time:', error);
      toast({
        title: "Error",
        description: "Failed to log time. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsLogging(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[80vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Clock className="h-5 w-5" />
            Log Manual Time
          </DialogTitle>
        </DialogHeader>

        <div className="flex-1 space-y-4 overflow-hidden">
          {/* Task Selection */}
          <div className="space-y-2">
            <Label>Select Task</Label>
            <div className="relative">
              <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search tasks..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10"
              />
            </div>
          </div>

          {/* Task List */}
          <div className="flex-1 overflow-y-auto space-y-3 max-h-64">
            {loading ? (
              <div className="text-center py-4 text-muted-foreground">
                Loading tasks...
              </div>
            ) : Object.keys(projectGroups).length === 0 ? (
              <div className="text-center py-4 text-muted-foreground">
                No tasks found
              </div>
            ) : (
              Object.entries(projectGroups).map(([projectTitle, projectTasks]) => (
                <div key={projectTitle} className="space-y-2">
                  <h4 className="text-sm font-medium text-muted-foreground">{projectTitle}</h4>
                  {projectTasks.map((task) => (
                    <Card
                      key={task.checklist_id}
                      className={`cursor-pointer transition-colors ${
                        selectedTask?.checklist_id === task.checklist_id 
                          ? 'ring-2 ring-primary bg-accent' 
                          : 'hover:bg-accent'
                      }`}
                      onClick={() => setSelectedTask(task)}
                    >
                      <CardContent className="p-3">
                        <div className="flex items-start justify-between">
                          <div className="space-y-1 flex-1">
                            <p className="font-medium text-sm">{task.task_title}</p>
                            {task.milestone_title && (
                              <p className="text-xs text-muted-foreground">{task.milestone_title}</p>
                            )}
                          </div>
                          <div className="flex items-center gap-2 ml-2 flex-shrink-0">
                            {task.est_minutes && (
                              <Badge variant="outline" className="text-xs">
                                {task.est_minutes}m est.
                              </Badge>
                            )}
                            <Badge
                              variant="outline"
                              className="text-xs"
                              style={{ 
                                borderColor: task.project_color || undefined,
                                color: task.project_color || undefined 
                              }}
                            >
                              {task.priority}
                            </Badge>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              ))
            )}
          </div>

          {/* Time Input */}
          <div className="space-y-2">
            <Label htmlFor="minutes">Time Spent (minutes)</Label>
            <Input
              id="minutes"
              type="number"
              placeholder="Enter minutes worked"
              value={minutes}
              onChange={(e) => setMinutes(e.target.value)}
              min="1"
              disabled={!selectedTask}
            />
          </div>

          {/* Selected Task Summary */}
          {selectedTask && (
            <Card className="bg-accent">
              <CardContent className="p-3">
                <p className="text-sm font-medium">Selected: {selectedTask.task_title}</p>
                <p className="text-xs text-muted-foreground">
                  {selectedTask.project_title} → {selectedTask.milestone_title}
                </p>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Actions */}
        <div className="flex justify-end gap-2 pt-4 border-t">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button 
            onClick={handleSubmit} 
            disabled={!selectedTask || !minutes || isLogging}
          >
            {isLogging ? 'Logging...' : 'Log Time'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}