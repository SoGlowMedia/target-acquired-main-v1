// Date hierarchy and parsing utilities
import { parseDateOnly } from './utils';

/**
 * Get the most specific due date from the hierarchy: task > milestone > project
 */
export function getEffectiveDueDate(
  taskDueDate: string | null,
  milestoneDueDate: string | null, 
  projectDueDate: string | null
): string | null {
  return taskDueDate || milestoneDueDate || projectDueDate;
}

/**
 * Get the most specific start date from the hierarchy: task > milestone > project
 */
export function getEffectiveStartDate(
  taskStartDate: string | null,
  milestoneStartDate: string | null,
  projectStartDate: string | null
): string | null {
  return taskStartDate || milestoneStartDate || projectStartDate;
}

/**
 * Parse dates flexibly - handles both ISO timestamps and date-only strings
 * Always extracts YYYY-MM-DD portion to avoid timezone shifts
 */
export function parseFlexibleDate(dateString: string): Date {
  // Extract YYYY-MM-DD portion from any date string that starts with this format
  const dateOnlyMatch = dateString.match(/^\d{4}-\d{2}-\d{2}/);
  if (dateOnlyMatch) {
    // Use parseDateOnly to ensure local date interpretation
    console.log('parseFlexibleDate: extracting date-only from', dateString, 'as', dateOnlyMatch[0]);
    return parseDateOnly(dateOnlyMatch[0]);
  } else {
    // Fallback for other date formats
    console.log('parseFlexibleDate: using Date constructor for', dateString);
    return new Date(dateString);
  }
}