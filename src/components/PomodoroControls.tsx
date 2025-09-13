import { useState, useEffect, useRef, useCallback } from 'react';
import { Play, Pause, Square, RotateCcw, Plus, Minus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useTimer } from '@/hooks/useTimer';
import { TaskPickerModal } from './TaskPickerModal';
import { TaskRowWithPerformance } from '@/hooks/useTasksWithPerformance';
import { useToast } from '@/hooks/use-toast';

export function PomodoroControls() {
  const { 
    activeSession, 
    elapsedSeconds, 
    isActive, 
    startSession, 
    endSession, 
    formatTime,
    refreshSession,
    refreshTodayMinutes
  } = useTimer();
  const [showTaskPicker, setShowTaskPicker] = useState(false);
  const [selectedTask, setSelectedTask] = useState<TaskRowWithPerformance | null>(null);
  const [targetDurationSeconds, setTargetDurationSeconds] = useState(25 * 60); // 25 minutes default
  const [isDragging, setIsDragging] = useState(false);
  const { toast } = useToast();

  // Refs to prevent race conditions and duplicates
  const completedForSessionRef = useRef<string | null>(null);
  const isEndingRef = useRef(false);
  const activeNotificationRef = useRef<Notification | null>(null);

  // Helper function for desktop notifications
  const notifyDesktop = (title: string, body: string, tag: string) => {
    if ('Notification' in window && Notification.permission === 'granted') {
      // Close any existing notification
      if (activeNotificationRef.current) {
        activeNotificationRef.current.close();
      }
      
      const notification = new Notification(title, {
        body,
        icon: '/favicon.ico',
        tag
      });
      
      activeNotificationRef.current = notification;
      
      // Auto-close after 5 seconds
      setTimeout(() => {
        notification.close();
        if (activeNotificationRef.current === notification) {
          activeNotificationRef.current = null;
        }
      }, 5000);
    }
  };

  const handleStop = async (silent: boolean = false) => {
    await endSession();
    // Refetch counters & analytics
    await refreshSession();
    await refreshTodayMinutes();
    
    if (!silent) {
      toast({
        title: "Timer stopped",
        description: "Session ended successfully.",
      });
      notifyDesktop("Timer Stopped", "Session ended successfully.", "timer-stopped");
    }
  };

  // Calculate remaining time
  const remainingSeconds = Math.max(0, targetDurationSeconds - elapsedSeconds);
  const progressPercentage = targetDurationSeconds > 0 ? (elapsedSeconds / targetDurationSeconds) * 100 : 0;

  // Stable completion handler using refs to prevent duplicates
  const handleCompletion = useCallback(async () => {
    if (isEndingRef.current || !activeSession) return;
    
    isEndingRef.current = true;
    
    const isBreakSession = activeSession.kind === 'break';
    const title = isBreakSession ? 'Break time complete! ⏰' : 'Work session complete! 🍅';
    const description = isBreakSession ? 'Break time is over. Ready to get back to work?' : 'Great job! Time to take a break.';
    
    toast({
      title,
      description,
    });
    
    notifyDesktop(title, description, `session-complete-${activeSession.id}`);
    
    // Auto end the session (silent to prevent double notifications)
    await handleStop(true);
    
    isEndingRef.current = false;
  }, [activeSession, handleStop, toast]);

  // Check if timer is complete - stable effect with session tracking
  useEffect(() => {
    if (!activeSession || !isActive || remainingSeconds > 0 || elapsedSeconds === 0) {
      return;
    }
    
    // Prevent duplicate completion for same session
    if (completedForSessionRef.current === activeSession.id) {
      return;
    }
    
    completedForSessionRef.current = activeSession.id;
    handleCompletion();
  }, [remainingSeconds, isActive, elapsedSeconds, activeSession, handleCompletion]);

  // Reset completion tracking when session changes
  useEffect(() => {
    if (!activeSession) {
      completedForSessionRef.current = null;
      isEndingRef.current = false;
      
      // Close any active notification
      if (activeNotificationRef.current) {
        activeNotificationRef.current.close();
        activeNotificationRef.current = null;
      }
    }
  }, [activeSession]);

  const handleStartWork = async () => {
    // Request notification permission on first user interaction
    if ('Notification' in window && Notification.permission === 'default') {
      await Notification.requestPermission();
    }
    
    if (!selectedTask) {
      setShowTaskPicker(true);
    } else {
      startWorkSession();
    }
  };

  const startWorkSession = async () => {
    if (!selectedTask || !selectedTask.checklist_id || !selectedTask.project_id) return;
    
    await startSession(
      selectedTask.project_id, 
      selectedTask.milestone_id || undefined,
      selectedTask.checklist_id,
      'work'
    );
    
    toast({
      title: "Work timer started! 🍅",
      description: `Working on: ${selectedTask.task_title}`,
    });
    
    notifyDesktop("Work Timer Started! 🍅", `Working on: ${selectedTask.task_title}`, "work-timer-started");
  };

  const handleStartBreak = async () => {
    // Require current project context from last selected task
    if (!selectedTask || !selectedTask.project_id) return;
    
    // Set break timer to 5 minutes
    setTargetDurationSeconds(5 * 60);
    
    await startSession(selectedTask.project_id, undefined, undefined, 'break');
    
    toast({
      title: "Break timer started! ⏸️",
      description: "Time to take a well-deserved break.",
    });
    
    notifyDesktop("Break Timer Started! ⏸️", "Time to take a well-deserved break.", "break-timer-started");
  };

  const handleTaskSelected = (taskRow: TaskRowWithPerformance) => {
    setSelectedTask(taskRow);
    setShowTaskPicker(false);
    
    // Immediately start work session with selected task
    if (taskRow.checklist_id && taskRow.project_id) {
      startSession(
        taskRow.project_id,
        taskRow.milestone_id || undefined,
        taskRow.checklist_id,
        'work'
      );
    }
  };

  const adjustTime = (minutes: number) => {
    const newDuration = Math.max(5 * 60, targetDurationSeconds + (minutes * 60)); // Minimum 5 minutes
    setTargetDurationSeconds(newDuration);
  };

  const formatCountdownTime = (seconds: number): string => {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes.toString().padStart(2, '0')}:${remainingSeconds.toString().padStart(2, '0')}`;
  };

  const handleCircleInteraction = (event: React.MouseEvent<SVGCircleElement>) => {
    if (isActive || isDragging) return;
    
    const circle = event.currentTarget;
    const rect = circle.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    
    const angle = Math.atan2(event.clientY - centerY, event.clientX - centerX);
    const normalizedAngle = (angle + Math.PI / 2) % (Math.PI * 2);
    const percentage = normalizedAngle / (Math.PI * 2);
    
    const newDuration = Math.max(5 * 60, Math.round(percentage * 60 * 60)); // Max 1 hour, min 5 minutes
    setTargetDurationSeconds(newDuration);
  };

  const currentTask = activeSession ? selectedTask : null;

  return (
    <>
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <CardTitle className="flex items-center justify-center gap-2">
            {activeSession && (
              <Badge variant={activeSession.kind === 'work' ? 'default' : 'secondary'}>
                {activeSession.kind === 'work' ? 'Work' : 'Break'}
              </Badge>
            )}
            Timer
          </CardTitle>
          {currentTask && (
            <div className="text-sm text-muted-foreground">
              {currentTask.task_title}
            </div>
          )}
        </CardHeader>
        <CardContent className="text-center space-y-4">
          {/* Timer Ring with draggable progress */}
          <div className="relative w-40 h-40 mx-auto">
            <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
              {/* Background circle */}
              <circle
                cx="50"
                cy="50"
                r="45"
                fill="none"
                stroke="hsl(var(--muted))"
                strokeWidth="6"
              />
              {/* Progress circle */}
              <circle
                cx="50"
                cy="50"
                r="45"
                fill="none"
                stroke={remainingSeconds === 0 ? "hsl(var(--destructive))" : "hsl(var(--primary))"}
                strokeWidth="6"
                strokeLinecap="round"
                strokeDasharray={`${2 * Math.PI * 45}`}
                strokeDashoffset={`${2 * Math.PI * 45 * (1 - progressPercentage / 100)}`}
                className="transition-all duration-1000 ease-linear"
                onClick={handleCircleInteraction}
                onMouseDown={() => !isActive && setIsDragging(true)}
                onMouseUp={() => setIsDragging(false)}
                style={{ cursor: !isActive ? 'pointer' : 'default' }}
              />
            </svg>
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="text-3xl font-mono font-bold">
                {formatCountdownTime(remainingSeconds)}
              </div>
            </div>
          </div>

          {/* Time adjustment controls */}
          {isActive && (
            <div className="flex items-center justify-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => adjustTime(-5)}
                disabled={targetDurationSeconds <= 5 * 60}
              >
                <Minus className="h-3 w-3" />
                5m
              </Button>
              <span className="text-sm font-medium text-muted-foreground px-2">
                {Math.round(targetDurationSeconds / 60)}min target
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => adjustTime(5)}
              >
                <Plus className="h-3 w-3" />
                5m
              </Button>
            </div>
          )}
          
          <div className="flex gap-2 justify-center flex-wrap">
            {!isActive ? (
              <>
                <Button onClick={handleStartWork} className="flex items-center gap-2">
                  <Play className="h-4 w-4" />
                  Start Work
                </Button>
                {selectedTask && (
                  <Button 
                    onClick={() => setShowTaskPicker(true)} 
                    variant="outline" 
                    size="sm"
                    className="flex items-center gap-2"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Change Task
                  </Button>
                )}
              </>
            ) : (
              <>
                <Button onClick={() => handleStop()} variant="outline" className="flex items-center gap-2">
                  <Square className="h-4 w-4" />
                  Stop
                </Button>
                {activeSession?.kind === 'work' && selectedTask?.project_id && (
                  <Button onClick={handleStartBreak} variant="secondary" className="flex items-center gap-2">
                    <Pause className="h-4 w-4" />
                    Take Break
                  </Button>
                )}
              </>
            )}
          </div>

          {selectedTask && (
            <div className="text-xs text-muted-foreground pt-2 border-t">
              <div className="flex items-center justify-center gap-2">
                <div 
                  className="w-2 h-2 rounded-full" 
                  style={{ backgroundColor: selectedTask.project_color || '#6e56cf' }}
                />
                {selectedTask.project_title} • {selectedTask.milestone_title}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <TaskPickerModal 
        open={showTaskPicker}
        onOpenChange={setShowTaskPicker}
        onSelect={handleTaskSelected}
      />
    </>
  );
}