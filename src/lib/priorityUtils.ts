import { differenceInDays, isAfter, startOfDay } from 'date-fns';

export type Priority = 'low' | 'medium' | 'high';

/**
 * Calculates priority based on due date relative to current date
 * Rules:
 * - High: due within 24 hours or overdue
 * - Medium: due more than 24 hours but less than 7 days
 * - Low: due more than 7 days
 */
export function calculatePriorityFromDueDate(dueDate: string | null): Priority | null {
  if (!dueDate) {
    return null; // No due date means no automatic priority
  }

  const now = startOfDay(new Date());
  const due = startOfDay(new Date(dueDate));
  
  // If overdue (due date is before today)
  if (isAfter(now, due)) {
    console.log(`Task is overdue (due: ${dueDate}) → HIGH priority`);
    return 'high';
  }
  
  const daysUntilDue = differenceInDays(due, now);
  console.log(`Days until due: ${daysUntilDue} for due date: ${dueDate}`);
  
  // Due within 1 day (0 or 1 day) - within 24 hours
  if (daysUntilDue <= 1) {
    console.log(`Due within 24 hours → HIGH priority`);
    return 'high';
  }
  
  // Due within 7 days (less than one week)
  if (daysUntilDue < 7) {
    console.log(`Due within 1 week → MEDIUM priority`);
    return 'medium';
  }
  
  // Due more than 7 days (more than one week)
  console.log(`Due more than 1 week → LOW priority`);
  return 'low';
}

/**
 * Gets priority badge variant for UI display
 */
export function getPriorityVariant(priority: Priority | null): "default" | "secondary" | "destructive" {
  switch (priority) {
    case 'high':
      return 'destructive';
    case 'medium':
      return 'default';
    case 'low':
      return 'secondary';
    default:
      return 'secondary';
  }
}

/**
 * Gets priority display text
 */
export function getPriorityText(priority: Priority | null): string {
  switch (priority) {
    case 'high':
      return 'High';
    case 'medium':
      return 'Medium';
    case 'low':
      return 'Low';
    default:
      return 'None';
  }
}