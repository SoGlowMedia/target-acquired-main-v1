import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

// Time conversion utilities
export function minutesToHours(minutes: number): number {
  return Math.round((minutes / 60) * 100) / 100; // Round to 2 decimal places
}

export function hoursToMinutes(hours: number): number {
  return Math.round(hours * 60);
}

export function formatTime(minutes: number): string {
  const hours = minutesToHours(minutes);
  return `${hours}h`;
}

export function formatTimeWithLabel(minutes: number, label: string): string {
  const hours = minutesToHours(minutes);
  return `${label}: ${hours}h`;
}

// Date utilities to handle YYYY-MM-DD strings correctly
export function parseDateOnly(dateString: string): Date {
  // Parse date as local date to avoid timezone shifts
  const [year, month, day] = dateString.split('-').map(Number);
  return new Date(year, month - 1, day); // month is 0-indexed
}

export function formatDateBadge(dateString: string): string {
  const date = parseDateOnly(dateString);
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function formatDateFull(dateString: string): string {
  const date = parseDateOnly(dateString);
  return date.toLocaleDateString('en-US', { 
    month: 'short', 
    day: 'numeric', 
    year: 'numeric' 
  });
}

// Format date to YYYY-MM-DD string in local timezone (no UTC conversion)
export function formatDateKeyLocal(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// Get local day boundaries as UTC ISO strings
export function getLocalDayRangeUtc(date: Date = new Date()): { start: string; end: string } {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  return {
    start: start.toISOString(),
    end: end.toISOString()
  };
}
