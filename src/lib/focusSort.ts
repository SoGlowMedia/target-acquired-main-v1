import { TaskRowWithPerformance } from '@/hooks/useTasksWithPerformance';
import { parseFlexibleDate } from './dateHierarchy';
import { startOfDay, isSameDay } from 'date-fns';

/**
 * Specialized sorting for Focus page tasks:
 * 1. High priority + overrun tasks first
 * 2. High priority + due today tasks next
 * 3. High priority + on-track tasks next
 * 4. All other tasks sorted by due date (nearest first)
 */
export function compareFocusTasks(a: TaskRowWithPerformance, b: TaskRowWithPerformance): number {
  const today = startOfDay(new Date());
  
  // Helper function to check if task is due today
  const isDueToday = (task: TaskRowWithPerformance): boolean => {
    if (!task.effective_due_date) return false;
    const dueDate = parseFlexibleDate(task.effective_due_date);
    return isSameDay(dueDate, today);
  };
  
  // Helper function to get task priority score for sorting
  const getPriorityScore = (task: TaskRowWithPerformance): number => {
    const isHighPriority = task.priority === 'high';
    const isOverrun = task.performance.status === 'overrun';
    const isDueTodayTask = isDueToday(task);
    const isOnTrack = task.performance.status === 'on-track';
    
    // High priority + overrun = highest priority (4)
    if (isHighPriority && isOverrun) return 4;
    
    // High priority + due today = second highest (3)  
    if (isHighPriority && isDueTodayTask) return 3;
    
    // High priority + on-track = third highest (2)
    if (isHighPriority && isOnTrack) return 2;
    
    // All other tasks = lowest priority (1)
    return 1;
  };
  
  const aScore = getPriorityScore(a);
  const bScore = getPriorityScore(b);
  
  // If scores are different, sort by score (higher score first)
  if (aScore !== bScore) {
    return bScore - aScore;
  }
  
  // If same score, sort by due date (nearest first)
  const aDue = a.effective_due_date;
  const bDue = b.effective_due_date;
  
  // Tasks with due dates come before tasks without due dates
  if (aDue && !bDue) return -1;
  if (!aDue && bDue) return 1;
  
  // Both have due dates - sort by nearest first
  if (aDue && bDue) {
    const aDate = parseFlexibleDate(aDue);
    const bDate = parseFlexibleDate(bDue);
    return aDate.getTime() - bDate.getTime();
  }
  
  // Neither has due dates - maintain original order
  return 0;
}