// Performance tracking utilities
import { addDays, differenceInDays, format, isBefore, isAfter } from 'date-fns';
import { getEffectiveDueDate, getEffectiveStartDate, parseFlexibleDate } from './dateHierarchy';

export type TaskStatus = 'ahead' | 'on-track' | 'at-risk' | 'overrun' | 'unknown' | 'done';

export interface PerformanceMetrics {
  status: TaskStatus;
  statusLabel: string;
  projectedCompletion: Date | null;
  daysRemaining: number | null;
  requiredDailyPace: number; // minutes per day needed
  currentPace: number; // minutes per day average
  progressPercent: number;
  isOverdue: boolean;
}

export function calculatePerformanceMetrics(
  actualMinutes: number,
  estimatedMinutes: number | null,
  taskDueDate: string | null,
  milestoneDueDate: string | null,
  projectDueDate: string | null,
  firstSessionDate: string | null,
  status: 'todo' | 'doing' | 'done',
  taskStartDate?: string | null,
  milestoneStartDate?: string | null,
  projectStartDate?: string | null
): PerformanceMetrics {
  const today = new Date();
  
  // Handle done status immediately - check both DB status and completion timestamp
  if (status === 'done') {
    return {
      status: 'done',
      statusLabel: 'Done',
      projectedCompletion: null,
      daysRemaining: null,
      requiredDailyPace: 0,
      currentPace: 0,
      progressPercent: 100,
      isOverdue: false,
    };
  }

  // Determine effective dates using hierarchy: task > milestone > project
  const effectiveDueDate = getEffectiveDueDate(taskDueDate, milestoneDueDate, projectDueDate);
  const effectiveStartDate = getEffectiveStartDate(taskStartDate, milestoneStartDate, projectStartDate);
  
  // Calculate basic metrics
  const progressPercent = estimatedMinutes ? Math.min((actualMinutes / estimatedMinutes) * 100, 100) : 0;
  
  // Default metrics for cases without enough data
  const defaultMetrics: PerformanceMetrics = {
    status: 'unknown',
    statusLabel: 'Unknown',
    projectedCompletion: null,
    daysRemaining: null,
    requiredDailyPace: 0,
    currentPace: 0,
    progressPercent,
    isOverdue: false,
  };

  // Return early if we don't have estimate or due date - no performance calculation possible
  if (!estimatedMinutes || !effectiveDueDate) {
    return defaultMetrics;
  }

  const dueDateObj = parseFlexibleDate(effectiveDueDate);
  const isOverdue = isAfter(today, dueDateObj);
  const daysRemaining = Math.max(0, differenceInDays(dueDateObj, today));
  
  // Calculate current pace (minutes per day)
  let currentPace = 0;
  let elapsedDays = 0;
  let totalDays = 0;
  
  if (firstSessionDate) {
    const startDateObj = parseFlexibleDate(firstSessionDate);
    elapsedDays = Math.max(1, differenceInDays(today, startDateObj));
    currentPace = actualMinutes / elapsedDays;
  }
  
  // Calculate total project timeline for grace period logic
  if (effectiveStartDate) {
    const startDateObj = parseFlexibleDate(effectiveStartDate);
    totalDays = Math.max(1, differenceInDays(dueDateObj, startDateObj));
    if (!firstSessionDate) {
      // Use project start if no sessions yet
      elapsedDays = Math.max(0, differenceInDays(today, startDateObj));
    }
  } else if (firstSessionDate) {
    totalDays = Math.max(1, differenceInDays(dueDateObj, parseFlexibleDate(firstSessionDate)));
  }

  // Calculate required pace for remaining work
  const remainingMinutes = Math.max(0, estimatedMinutes - actualMinutes);
  const requiredDailyPace = daysRemaining > 0 ? remainingMinutes / daysRemaining : remainingMinutes;

  // Project completion date based on current pace
  let projectedCompletion: Date | null = null;
  if (currentPace > 0 && remainingMinutes > 0) {
    const daysToComplete = Math.ceil(remainingMinutes / currentPace);
    projectedCompletion = addDays(today, daysToComplete);
  } else if (remainingMinutes === 0) {
    projectedCompletion = today; // Already complete
  }

  // Determine performance status with robust classification
  let taskStatus: TaskStatus;
  let statusLabel: string;

  if (isOverdue && remainingMinutes > 0) {
    taskStatus = 'overrun';
    statusLabel = 'Overrun';
  } else if (remainingMinutes <= 0) {
    // Task has met or exceeded estimate but is NOT marked as done in database
    // This means it's performance-wise ahead, but work-wise still in progress
    taskStatus = 'ahead';
    statusLabel = 'Ahead';
  } else if (daysRemaining === 0) {
    taskStatus = remainingMinutes > 0 ? 'overrun' : 'ahead';
    statusLabel = remainingMinutes > 0 ? 'Due Today' : 'Ahead';
  } else if (projectedCompletion && isBefore(projectedCompletion, dueDateObj)) {
    taskStatus = 'ahead';
    statusLabel = 'Ahead';
  } else if (projectedCompletion && isAfter(projectedCompletion, dueDateObj)) {
    const daysLate = differenceInDays(projectedCompletion, dueDateObj);
    if (daysLate > 3) {
      taskStatus = 'at-risk';
      statusLabel = 'At Risk';
    } else {
      taskStatus = 'on-track';
      statusLabel = 'On Track';
    }
  } else if (currentPace > 0 && requiredDailyPace > 0) {
    const paceRatio = currentPace / requiredDailyPace;
    if (paceRatio >= 1.2) {
      taskStatus = 'ahead';
      statusLabel = 'Ahead';
    } else if (paceRatio >= 0.8) {
      taskStatus = 'on-track';
      statusLabel = 'On Track';
    } else {
      taskStatus = 'at-risk';
      statusLabel = 'At Risk';
    }
  } else {
    // Fallback classification when no pace data - use progress vs elapsed time
    const elapsedFraction = totalDays > 0 ? elapsedDays / totalDays : 0;
    const progressFraction = progressPercent / 100;
    
    if (elapsedFraction <= 0.4) {
      // Grace period early in timeline
      taskStatus = 'on-track';
      statusLabel = 'On Track';
    } else if (progressFraction >= elapsedFraction * 0.85) {
      // Progress is keeping up with elapsed time
      taskStatus = 'on-track';
      statusLabel = 'On Track';
    } else {
      // Falling behind
      taskStatus = 'at-risk';
      statusLabel = 'At Risk';
    }
  }

  return {
    status: taskStatus,
    statusLabel,
    projectedCompletion,
    daysRemaining,
    requiredDailyPace,
    currentPace,
    progressPercent,
    isOverdue,
  };
}

export function getStatusBadgeVariant(status: TaskStatus): 'default' | 'secondary' | 'destructive' | 'outline' {
  switch (status) {
    case 'ahead':
      return 'default'; // Will show as primary/success
    case 'on-track':
      return 'secondary'; // Neutral
    case 'at-risk':
      return 'outline'; // Warning style
    case 'overrun':
      return 'destructive'; // Red/error
    case 'done':
      return 'default'; // Success style
    default:
      return 'outline'; // Gray/unknown
  }
}

export function getStatusBadgeClassName(status: TaskStatus): string {
  switch (status) {
    case 'ahead':
      return 'bg-green-100 text-green-800 border-green-200 hover:bg-green-200 dark:bg-green-900 dark:text-green-100 dark:border-green-800';
    case 'on-track':
      return 'bg-blue-100 text-blue-800 border-blue-200 hover:bg-blue-200 dark:bg-blue-900 dark:text-blue-100 dark:border-blue-800';
    case 'at-risk':
      return 'bg-yellow-100 text-yellow-800 border-yellow-200 hover:bg-yellow-200 dark:bg-yellow-900 dark:text-yellow-100 dark:border-yellow-800';
    case 'overrun':
      return 'bg-red-100 text-red-800 border-red-200 hover:bg-red-200 dark:bg-red-900 dark:text-red-100 dark:border-red-800';
    case 'done':
      return 'bg-gray-100 text-gray-800 border-gray-200 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-100 dark:border-gray-700';
    default:
      return 'bg-gray-100 text-gray-800 border-gray-200 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-100 dark:border-gray-700';
  }
}

export function formatProjectedDate(date: Date | null): string {
  if (!date) return '--';
  return format(date, 'MMM d');
}