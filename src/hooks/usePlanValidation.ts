import { useState, useMemo } from 'react';
import { Plan } from './useAIPlanner';
import { 
  validatePlan, 
  validateMilestoneDates, 
  validateChecklistItemDates,
  isValidEstimate,
  formatDateValidationError,
  getChecklistItemColor
} from '@/lib/planValidation';

export interface ValidationState {
  isValid: boolean;
  errors: string[];
  fieldErrors: Record<string, string>;
}

export function usePlanValidation(plan: Plan | null) {
  const [customErrors, setCustomErrors] = useState<Record<string, string>>({});

  // Main plan validation
  const validation = useMemo((): ValidationState => {
    if (!plan) {
      return { isValid: false, errors: [], fieldErrors: {} };
    }

    const { valid, errors } = validatePlan(plan);
    const fieldErrors: Record<string, string> = { ...customErrors };

    return {
      isValid: valid && Object.keys(customErrors).length === 0,
      errors,
      fieldErrors
    };
  }, [plan, customErrors]);

  // Validate specific milestone dates
  const validateMilestone = (
    milestoneIndex: number,
    startDate: string,
    endDate: string
  ) => {
    if (!plan) return { valid: false, error: 'No plan provided' };

    return validateMilestoneDates(
      startDate,
      endDate,
      plan.project.startDate,
      plan.project.dueDate
    );
  };

  // Validate estimate value
  const validateEstimate = (value: number) => {
    return isValidEstimate(value);
  };

  // Get checklist item display color
  const getItemColor = (milestoneColor: string) => {
    return getChecklistItemColor(milestoneColor);
  };

  // Set custom field error
  const setFieldError = (fieldKey: string, error: string | null) => {
    setCustomErrors(prev => {
      const updated = { ...prev };
      if (error) {
        updated[fieldKey] = error;
      } else {
        delete updated[fieldKey];
      }
      return updated;
    });
  };

  // Clear all custom errors
  const clearErrors = () => {
    setCustomErrors({});
  };

  // Check if specific milestone dates are valid
  const isMilestoneDateValid = (milestoneIndex: number): boolean => {
    if (!plan || !plan.milestones[milestoneIndex]) return false;
    
    const milestone = plan.milestones[milestoneIndex];
    const result = validateMilestone(
      milestoneIndex,
      milestone.startDate,
      milestone.dueDate
    );
    
    return result.valid;
  };

  // Validate checklist item dates
  const validateChecklistItem = (
    milestoneIndex: number,
    itemIndex: number,
    itemStartDate?: string,
    itemDueDate?: string
  ) => {
    if (!plan || !plan.milestones[milestoneIndex]) return { valid: false, error: 'No plan provided' };
    
    const milestone = plan.milestones[milestoneIndex];
    return validateChecklistItemDates(
      itemStartDate,
      itemDueDate,
      milestone.startDate,
      milestone.dueDate,
      plan.project.startDate,
      plan.project.dueDate
    );
  };

  // Get user-friendly date error message
  const getDateErrorMessage = (fieldName: string): string => {
    if (!plan) return '';
    
    return formatDateValidationError(
      fieldName,
      plan.project.startDate,
      plan.project.dueDate
    );
  };

  return {
    validation,
    validateMilestone,
    validateChecklistItem,
    validateEstimate,
    getItemColor,
    setFieldError,
    clearErrors,
    isMilestoneDateValid,
    getDateErrorMessage,
    // Convenience getters
    isValid: validation.isValid,
    errors: validation.errors,
    fieldErrors: validation.fieldErrors,
    canApplyPlan: validation.isValid && plan?.action !== undefined
  };
}