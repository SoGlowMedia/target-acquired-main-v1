import { Plan } from "@/hooks/useAIPlanner";

/**
 * Darkens a hex color by the specified amount
 * @param hex - Hex color string (e.g., "#7957FF")
 * @param amount - Amount to darken (0.0 to 1.0, default 0.2)
 * @returns Darkened hex color string
 */
export function darken(hex: string, amount = 0.2): string {
  // Remove # if present and ensure we have a valid hex
  const cleanHex = hex.replace('#', '');
  if (cleanHex.length !== 6) {
    console.warn(`Invalid hex color: ${hex}`);
    return hex; // Return original if invalid
  }

  const n = (h: string) => Math.max(0, Math.min(255, parseInt(h, 16)));
  const r = n(cleanHex.slice(0, 2));
  const g = n(cleanHex.slice(2, 4)); 
  const b = n(cleanHex.slice(4, 6));
  
  const d = (v: number) => Math.round(v * (1 - amount));
  
  return `#${[d(r), d(g), d(b)]
    .map(v => v.toString(16).padStart(2, "0"))
    .join("")}`;
}

/**
 * Checks if a date is within the specified range (inclusive)
 * @param date - Date to check (YYYY-MM-DD format)
 * @param start - Start date (YYYY-MM-DD format)
 * @param end - End date (YYYY-MM-DD format)
 * @returns True if date is within range
 */
export function within(date: string, start: string, end: string): boolean {
  try {
    const d = new Date(date).getTime();
    const s = new Date(start).getTime();
    const e = new Date(end).getTime();
    
    // Check for invalid dates
    if (isNaN(d) || isNaN(s) || isNaN(e)) {
      console.warn(`Invalid date format in within check: ${date}, ${start}, ${end}`);
      return false;
    }
    
    return d >= s && d <= e;
  } catch (error) {
    console.error('Error in date validation:', error);
    return false;
  }
}

/**
 * Gets the display color for a checklist item (2 shades darker than milestone)
 * @param milestoneColor - The milestone's hex color
 * @returns Darkened color for checklist item display
 */
export function getChecklistItemColor(milestoneColor: string): string {
  return darken(milestoneColor, 0.3); // Slightly more darkening for better contrast
}

/**
 * Validates estimate minutes
 * @param estMinutes - Estimated minutes value
 * @returns True if valid (>= 0)
 */
export function isValidEstimate(estMinutes: number): boolean {
  return typeof estMinutes === 'number' && estMinutes >= 0 && !isNaN(estMinutes);
}

/**
 * Validates that milestone dates are within project bounds
 * @param milestoneStart - Milestone start date
 * @param milestoneEnd - Milestone end date  
 * @param projectStart - Project start date
 * @param projectEnd - Project end date
 * @returns Validation result with error message if invalid
 */
export function validateMilestoneDates(
  milestoneStart: string,
  milestoneEnd: string,
  projectStart: string,
  projectEnd: string
): { valid: boolean; error?: string } {
  // Check if milestone start is within project bounds
  if (!within(milestoneStart, projectStart, projectEnd)) {
    return {
      valid: false,
      error: `Milestone start date must be between ${projectStart} and ${projectEnd}`
    };
  }
  
  // Check if milestone end is within project bounds
  if (!within(milestoneEnd, projectStart, projectEnd)) {
    return {
      valid: false,
      error: `Milestone end date must be between ${projectStart} and ${projectEnd}`
    };
  }
  
  // Check if milestone start is before or equal to milestone end
  if (new Date(milestoneStart).getTime() > new Date(milestoneEnd).getTime()) {
    return {
      valid: false,
      error: 'Milestone start date must be before or equal to end date'
    };
  }
  
  return { valid: true };
}

/**
 * Validates checklist item dates against milestone and project bounds
 * @param itemStart - Item start date (optional)
 * @param itemEnd - Item end date (optional)
 * @param milestoneStart - Milestone start date
 * @param milestoneEnd - Milestone end date
 * @param projectStart - Project start date
 * @param projectEnd - Project end date
 * @returns Validation result with error message if invalid
 */
export function validateChecklistItemDates(
  itemStart: string | undefined,
  itemEnd: string | undefined,
  milestoneStart: string,
  milestoneEnd: string,
  projectStart: string,
  projectEnd: string
): { valid: boolean; error?: string } {
  // Skip validation if no item dates provided
  if (!itemStart && !itemEnd) {
    return { valid: true };
  }
  
  // If only one date is provided, validate it against milestone bounds
  if (itemStart && !itemEnd) {
    if (!within(itemStart, milestoneStart, milestoneEnd)) {
      return {
        valid: false,
        error: `Task start date must be between ${milestoneStart} and ${milestoneEnd}`
      };
    }
  }
  
  if (itemEnd && !itemStart) {
    if (!within(itemEnd, milestoneStart, milestoneEnd)) {
      return {
        valid: false,
        error: `Task end date must be between ${milestoneStart} and ${milestoneEnd}`
      };
    }
  }
  
  // If both dates provided, validate range and bounds
  if (itemStart && itemEnd) {
    // Check start <= end
    if (new Date(itemStart).getTime() > new Date(itemEnd).getTime()) {
      return {
        valid: false,
        error: 'Task start date must be before or equal to end date'
      };
    }
    
    // Check both dates are within milestone bounds
    if (!within(itemStart, milestoneStart, milestoneEnd)) {
      return {
        valid: false,
        error: `Task start date must be between ${milestoneStart} and ${milestoneEnd}`
      };
    }
    
    if (!within(itemEnd, milestoneStart, milestoneEnd)) {
      return {
        valid: false,
        error: `Task end date must be between ${milestoneStart} and ${milestoneEnd}`
      };
    }
  }
  
  return { valid: true };
}

/**
 * Validates an entire plan for date consistency and estimate validity
 * @param plan - The plan to validate
 * @returns Validation result with any errors found
 */
export function validatePlan(plan: Plan): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  
  // Validate project dates
  if (new Date(plan.project.startDate).getTime() > new Date(plan.project.dueDate).getTime()) {
    errors.push('Project start date must be before or equal to due date');
  }
  
  // Validate each milestone
  plan.milestones.forEach((milestone, milestoneIndex) => {
    // Check milestone dates against project bounds
    const milestoneValidation = validateMilestoneDates(
      milestone.startDate,
      milestone.dueDate,
      plan.project.startDate,
      plan.project.dueDate
    );
    
    if (!milestoneValidation.valid) {
      errors.push(`Milestone ${milestoneIndex + 1}: ${milestoneValidation.error}`);
    }
    
    // Validate checklist items
    milestone.checklistItems.forEach((item, itemIndex) => {
      // Validate estimates
      if (!isValidEstimate(item.estMinutes)) {
        errors.push(
          `Milestone ${milestoneIndex + 1}, Item ${itemIndex + 1}: Estimate must be 0 or greater`
        );
      }
      
      // Validate item dates if provided
      if (item.startDate || item.dueDate) {
        const itemValidation = validateChecklistItemDates(
          item.startDate,
          item.dueDate,
          milestone.startDate,
          milestone.dueDate,
          plan.project.startDate,
          plan.project.dueDate
        );
        
        if (!itemValidation.valid) {
          errors.push(`Milestone ${milestoneIndex + 1}, Item ${itemIndex + 1}: ${itemValidation.error}`);
        }
      }
    });
  });
  
  return {
    valid: errors.length === 0,
    errors
  };
}

/**
 * Format date validation error for user display
 * @param fieldName - Name of the field with error
 * @param projectStart - Project start date
 * @param projectEnd - Project end date
 * @returns User-friendly error message
 */
export function formatDateValidationError(
  fieldName: string, 
  projectStart: string, 
  projectEnd: string
): string {
  return `${fieldName} must be between ${new Date(projectStart).toLocaleDateString()} and ${new Date(projectEnd).toLocaleDateString()}`;
}