import { useState } from 'react';
import { Search, Clock, Folder, Target } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useTasksWithPerformance, TaskRowWithPerformance } from '@/hooks/useTasksWithPerformance';
import { minutesToHours } from '@/lib/utils';
import { 
  calculatePerformanceMetrics, 
  getStatusBadgeClassName,
  type TaskStatus 
} from '@/lib/performanceUtils';
import { compareFocusTasks } from '@/lib/focusSort';

interface TaskPickerModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (taskRow: TaskRowWithPerformance) => void;
}

export function TaskPickerModal({ open, onOpenChange, onSelect }: TaskPickerModalProps) {
  const { data: tasks, loading, error } = useTasksWithPerformance();
  const [searchTerm, setSearchTerm] = useState('');

  // Filter non-done tasks
  const nonDoneTasks = tasks?.filter(task => task.status !== 'done') || [];
  
  const filteredTasks = nonDoneTasks.filter(task =>
    task.task_title?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    task.project_title?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    task.milestone_title?.toLowerCase().includes(searchTerm.toLowerCase())
  ) || [];

  // Group tasks by project
  const groupedTasks = filteredTasks.reduce((acc, task) => {
    const projectId = task.project_id || 'unknown';
    if (!acc[projectId]) {
      acc[projectId] = {
        project: task,
        tasks: []
      };
    }
    acc[projectId].tasks.push(task);
    return acc;
  }, {} as Record<string, { project: TaskRowWithPerformance, tasks: TaskRowWithPerformance[] }>);

  const handleTaskSelect = (taskRow: TaskRowWithPerformance) => {
    onSelect(taskRow);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[80vh]">
        <DialogHeader>
          <DialogTitle>Select a Task</DialogTitle>
        </DialogHeader>
        
        <div className="space-y-4">
          <div className="relative">
            <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search tasks, projects, or milestones..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10"
            />
          </div>

          <ScrollArea className="h-[400px]">
            <div className="space-y-4">
              {loading ? (
                <div className="text-center py-8 text-muted-foreground">
                  Loading tasks...
                </div>
              ) : error ? (
                <div className="text-center py-8 text-destructive">
                  Failed to load tasks. Please try again.
                </div>
              ) : Object.keys(groupedTasks).length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  No tasks found
                </div>
              ) : (
        Object.values(groupedTasks).map(({ project, tasks }) => (
          <div key={project.project_id} className="space-y-2">
            <div className="flex items-center gap-2 px-2 py-1 text-sm font-medium">
              <div 
                className="w-3 h-3 rounded-full" 
                style={{ backgroundColor: project.project_color || '#6e56cf' }}
              />
              <Folder className="h-4 w-4" />
              {project.project_title}
            </div>
            {tasks
              .sort(compareFocusTasks)
              .map((task) => (
                        <Button
                          key={task.checklist_id}
                          variant="ghost"
                          className="w-full p-3 h-auto text-left justify-start ml-4"
                          onClick={() => handleTaskSelect(task)}
                        >
                          <div className="flex flex-col gap-1 w-full">
                            <div className="font-medium">{task.task_title}</div>
                            
                            <div className="flex items-center gap-2 text-sm text-muted-foreground flex-wrap">
                              <div className="flex items-center gap-1">
                                <Target className="h-3 w-3" />
                                {task.milestone_title}
                              </div>
                              
                              {task.est_minutes && (
                                <div className="flex items-center gap-1">
                                  <Clock className="h-3 w-3" />
                                  {minutesToHours(task.est_minutes)}h
                                </div>
                              )}
                              
                              <Badge variant="outline" className="text-xs">
                                {task.status}
                              </Badge>

                              {task.est_minutes && (
                                <Badge 
                                  variant="outline" 
                                  className={`text-xs ${getStatusBadgeClassName(task.performance.status)}`}
                                >
                                  {task.performance.statusLabel}
                                </Badge>
                              )}
                            </div>
                          </div>
                        </Button>
                    ))}
                  </div>
                ))
              )}
            </div>
          </ScrollArea>
        </div>
      </DialogContent>
    </Dialog>
  );
}