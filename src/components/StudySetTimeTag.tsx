import React from 'react';
import { Badge } from '@/components/ui/badge';
import { Clock } from 'lucide-react';
import { useStudySetSummary } from '@/hooks/useStudyTime';

interface StudySetTimeTagProps {
  studySetId: string;
  className?: string;
}

export const StudySetTimeTag: React.FC<StudySetTimeTagProps> = ({ 
  studySetId, 
  className = '' 
}) => {
  const { summary, isLoading } = useStudySetSummary(studySetId);

  if (isLoading || summary.totalMinutes === 0) {
    return null;
  }

  const formatTime = (minutes: number) => {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    if (hours > 0) {
      return `${hours}h ${mins}m`;
    }
    return `${mins}m`;
  };

  return (
    <Badge 
      variant="secondary" 
      className={`flex items-center gap-1 text-xs ${className}`}
    >
      <Clock className="w-3 h-3" />
      {formatTime(summary.totalMinutes)}
      {summary.sessionCount > 1 && (
        <span className="text-muted-foreground ml-1">
          ({summary.sessionCount} sessions)
        </span>
      )}
    </Badge>
  );
};