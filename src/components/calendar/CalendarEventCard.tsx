import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Calendar, Clock, ExternalLink } from 'lucide-react';
import { cn } from '@/lib/utils';

interface CalendarEvent {
  id: string;
  title: string;
  description?: string;
  start_time: string;
  end_time?: string;
  is_all_day: boolean;
  calendar_service: string;
  external_event_id?: string;
}

interface CalendarEventCardProps {
  event: CalendarEvent;
  className?: string;
}

export function CalendarEventCard({ event, className }: CalendarEventCardProps) {
  const startDate = new Date(event.start_time);
  const endDate = event.end_time ? new Date(event.end_time) : null;
  
  const formatTime = (date: Date) => {
    return date.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  };

  const formatDate = (date: Date) => {
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    });
  };

  const isGoogleEvent = event.calendar_service === 'google';

  return (
    <Card className={cn('border-l-4', 
      isGoogleEvent ? 'border-l-blue-500' : 'border-l-green-500',
      className
    )}>
      <CardContent className="p-3">
        <div className="space-y-2">
          <div className="flex items-start justify-between">
            <h4 className="font-medium text-sm leading-tight">{event.title}</h4>
            {isGoogleEvent && (
              <Badge variant="secondary" className="text-xs">
                <ExternalLink className="w-3 h-3 mr-1" />
                Google
              </Badge>
            )}
          </div>
          
          {event.description && (
            <p className="text-xs text-muted-foreground line-clamp-2">
              {event.description}
            </p>
          )}
          
          <div className="flex items-center text-xs text-muted-foreground">
            {event.is_all_day ? (
              <div className="flex items-center">
                <Calendar className="w-3 h-3 mr-1" />
                <span>All day</span>
                {endDate && endDate.getTime() !== startDate.getTime() && (
                  <span className="ml-1">
                    • {formatDate(startDate)} - {formatDate(endDate)}
                  </span>
                )}
              </div>
            ) : (
              <div className="flex items-center">
                <Clock className="w-3 h-3 mr-1" />
                <span>{formatTime(startDate)}</span>
                {endDate && (
                  <span className="ml-1">- {formatTime(endDate)}</span>
                )}
              </div>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}