import { Clock, CheckCircle } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { useTimer } from '@/hooks/useTimer';
import { useUpdateChecklistStatus } from '@/hooks/useProjectMutations';
import { minutesToHours } from '@/lib/utils';
import { 
  getStatusBadgeClassName,
  type PerformanceMetrics 
} from '@/lib/performanceUtils';

interface ItemPomodoroProps {
  projectId: string;
  milestoneId?: string | null;
  checklistId: string;
  taskTitle: string;
  projectTitle: string;
  milestoneTitle?: string | null;
  projectColor?: string | null;
  estMinutes?: number | null;
  performance: PerformanceMetrics;
  status?: string | null;
  priority?: 'low' | 'medium' | 'high' | null;
}

export function ItemPomodoro({
  projectId,
  milestoneId,
  checklistId,
  taskTitle,
  projectTitle,
  milestoneTitle,
  projectColor,
  estMinutes,
  performance,
  status = 'todo',
  priority = 'medium'
}: ItemPomodoroProps) {
  const { isActive, activeSession } = useTimer();
  const updateStatus = useUpdateChecklistStatus();

  const isCurrentTask = activeSession?.checklist_item_id === checklistId;
  const isDone = status === 'done';

  const getPriorityBadge = () => {
    if (!priority || priority === 'medium') return null;
    
    const priorityConfig = {
      high: { text: 'High', className: 'bg-red-100 text-red-800 border-red-200 dark:bg-red-900 dark:text-red-100 dark:border-red-800' },
      low: { text: 'Low', className: 'bg-gray-100 text-gray-600 border-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700' }
    };
    
    const config = priorityConfig[priority];
    return (
      <Badge variant="outline" className={`text-xs ${config.className}`}>
        {config.text}
      </Badge>
    );
  };

  const handleStatusChange = (checked: boolean) => {
    const newStatus = checked ? 'done' : 'todo';
    updateStatus.mutate({ itemId: checklistId, status: newStatus });
  };

  return (
    <Card className={`transition-colors ${isCurrentTask ? 'border-primary bg-primary/5' : ''} ${isDone ? 'opacity-60' : ''}`}>
      <CardContent className="p-4">
        <div className="flex items-center justify-between">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-3 mb-2">
              <Checkbox
                checked={isDone}
                onCheckedChange={handleStatusChange}
                className="flex-shrink-0"
              />
              <h3 className={`font-medium truncate ${isDone ? 'line-through text-muted-foreground' : ''}`}>{taskTitle}</h3>
              {isDone && <CheckCircle className="h-4 w-4 text-green-600 flex-shrink-0" />}
            </div>
            <div className="flex items-center gap-2 mt-1 text-sm text-muted-foreground">
              <span style={{ color: projectColor || '#6e56cf' }}>
                {projectTitle}
              </span>
              {milestoneTitle && (
                <>
                  <span>•</span>
                  <span>{milestoneTitle}</span>
                </>
              )}
               {estMinutes && (
                 <>
                   <span>•</span>
                   <div className="flex items-center gap-1">
                     <Clock className="h-3 w-3" />
                     {minutesToHours(estMinutes)}h
                   </div>
                 </>
               )}
            </div>
          </div>
          
          <div className="flex items-center gap-2">
            {getPriorityBadge()}
            {isCurrentTask && (
              <Badge variant="default" className="text-xs">
                Active
              </Badge>
            )}
            {estMinutes && (
              <Badge 
                variant="outline" 
                className={`text-xs ${getStatusBadgeClassName(performance.status)}`}
              >
                {performance.statusLabel}
              </Badge>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}