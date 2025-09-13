import { Alert, AlertDescription } from '@/components/ui/alert';
import { AlertTriangle, CheckCircle } from 'lucide-react';
import { ValidationState } from '@/hooks/usePlanValidation';

interface PlanValidationMessageProps {
  validation: ValidationState;
  className?: string;
}

export function PlanValidationMessage({ validation, className = '' }: PlanValidationMessageProps) {
  if (validation.isValid) {
    return (
      <Alert className={`border-green-200 bg-green-50 ${className}`}>
        <CheckCircle className="h-4 w-4 text-green-600" />
        <AlertDescription className="text-green-800">
          Plan is valid and ready to apply!
        </AlertDescription>
      </Alert>
    );
  }

  if (validation.errors.length === 0 && Object.keys(validation.fieldErrors).length === 0) {
    return null;
  }

  return (
    <Alert variant="destructive" className={className}>
      <AlertTriangle className="h-4 w-4" />
      <AlertDescription>
        <div className="space-y-1">
          <p className="font-medium">Please fix the following issues:</p>
          <ul className="list-disc list-inside space-y-1 text-sm">
            {validation.errors.map((error, index) => (
              <li key={index}>{error}</li>
            ))}
            {Object.entries(validation.fieldErrors).map(([field, error]) => (
              <li key={field}>{error}</li>
            ))}
          </ul>
        </div>
      </AlertDescription>
    </Alert>
  );
}