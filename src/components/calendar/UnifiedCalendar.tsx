import { useState, useEffect } from 'react';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { CalendarEventCard } from './CalendarEventCard';
import { EmptyState } from '@/components/ui/empty-state';
import { Calendar, RefreshCw } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthProvider';
import { toast } from '@/hooks/use-toast';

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

type EventFilter = 'all' | 'internal' | 'google';

export function UnifiedCalendar() {
  const { session } = useAuth();
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<EventFilter>('all');
  const [hasGoogleIntegration, setHasGoogleIntegration] = useState(false);

  useEffect(() => {
    if (session?.user) {
      fetchEvents();
      checkGoogleIntegration();
    }
  }, [session?.user]);

  const checkGoogleIntegration = async () => {
    try {
      const { data, error } = await supabase
        .rpc('get_integration_status')
        .then(({ data, error }) => ({ 
          data: data?.find(integration => 
            integration.service_name === 'google_calendar' && integration.is_active
          ), 
          error 
        }));

      if (!error && data) {
        setHasGoogleIntegration(true);
      }
    } catch (error) {
      console.error('Error checking Google integration:', error);
    }
  };

  const fetchEvents = async () => {
    try {
      setLoading(true);
      
      // For now, we'll fetch from calendar_events table
      // In a real app, you might also have local events from other tables
      const { data, error } = await supabase
        .from('calendar_events')
        .select('*')
        .order('start_time', { ascending: true });

      if (error) {
        console.error('Error fetching events:', error);
        toast({
          title: 'Error',
          description: 'Failed to load calendar events',
          variant: 'destructive',
        });
        return;
      }

      setEvents(data || []);
    } catch (error) {
      console.error('Error fetching events:', error);
    } finally {
      setLoading(false);
    }
  };

  const filteredEvents = events.filter((event) => {
    switch (filter) {
      case 'internal':
        return event.calendar_service !== 'google';
      case 'google':
        return event.calendar_service === 'google';
      default:
        return true;
    }
  });

  // Group events by date
  const groupedEvents = filteredEvents.reduce((groups, event) => {
    const date = new Date(event.start_time).toDateString();
    if (!groups[date]) {
      groups[date] = [];
    }
    groups[date].push(event);
    return groups;
  }, {} as Record<string, CalendarEvent[]>);

  const sortedDates = Object.keys(groupedEvents).sort((a, b) => 
    new Date(a).getTime() - new Date(b).getTime()
  );

  if (loading) {
    return (
      <Card>
        <CardContent className="p-6">
          <div className="flex items-center justify-center space-x-2">
            <RefreshCw className="h-4 w-4 animate-spin" />
            <span>Loading calendar events...</span>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center space-x-2">
              <Calendar className="h-5 w-5" />
              <span>Calendar Events</span>
            </CardTitle>
            
            {hasGoogleIntegration && (
              <ToggleGroup 
                type="single" 
                value={filter} 
                onValueChange={(value) => value && setFilter(value as EventFilter)}
                className="justify-end"
              >
                <ToggleGroupItem value="all" size="sm">
                  All Events
                </ToggleGroupItem>
                <ToggleGroupItem value="internal" size="sm">
                  Internal Only
                </ToggleGroupItem>
                <ToggleGroupItem value="google" size="sm">
                  Google Only
                </ToggleGroupItem>
              </ToggleGroup>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {sortedDates.length === 0 ? (
            <EmptyState
              icon={Calendar}
              title={
                filter === 'google' && hasGoogleIntegration
                  ? 'No Google events found'
                  : 'No events found'
              }
              description={
                filter === 'google' && hasGoogleIntegration
                  ? 'No Google events in the selected time window. Try clicking "Sync now" in your calendar settings.'
                  : 'No calendar events to display. Connect your Google Calendar or create some events.'
              }
            />
          ) : (
            <div className="space-y-6">
              {sortedDates.map((date) => {
                const dateObj = new Date(date);
                const isToday = dateObj.toDateString() === new Date().toDateString();
                const isTomorrow = dateObj.toDateString() === new Date(Date.now() + 86400000).toDateString();
                
                let dateLabel = dateObj.toLocaleDateString('en-US', {
                  weekday: 'long',
                  month: 'long',
                  day: 'numeric',
                });
                
                if (isToday) {
                  dateLabel = `Today, ${dateLabel}`;
                } else if (isTomorrow) {
                  dateLabel = `Tomorrow, ${dateLabel}`;
                }

                return (
                  <div key={date} className="space-y-3">
                    <h3 className="font-semibold text-sm text-muted-foreground uppercase tracking-wide">
                      {dateLabel}
                    </h3>
                    <div className="grid gap-3">
                      {groupedEvents[date].map((event) => (
                        <CalendarEventCard key={event.id} event={event} />
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}