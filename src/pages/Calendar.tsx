import { CalendarConnect } from '@/components/CalendarConnect';
import { ProjectCalendar } from '@/components/calendar/ProjectCalendar';
import { UnifiedCalendar } from '@/components/calendar/UnifiedCalendar';
import { useAuth } from '@/contexts/AuthProvider';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Link } from 'react-router-dom';
import { Calendar as CalendarIcon, CalendarDays, ExternalLink } from 'lucide-react';

import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { toast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';

export default function Calendar() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { session } = useAuth();
  const connected = searchParams.get('connected');
  const error = searchParams.get('error');

  useEffect(() => {
    // Handle OAuth callback results
    if (connected === '1') {
      // Clear the URL parameter
      setSearchParams({});
      
      // Show success message and auto-sync
      toast({
        title: 'Calendar Connected!',
        description: 'Your Google Calendar has been connected successfully. Syncing events...',
      });

      // Auto-sync after successful connection
      if (session?.access_token) {
        setTimeout(async () => {
          try {
            const { data, error } = await supabase.functions.invoke('calendar-sync', {
              headers: {
                Authorization: `Bearer ${session.access_token}`,
              },
            });

            if (error) throw error;

            toast({
              title: 'Initial Sync Complete',
              description: `Imported ${data.imported} events from your Google Calendar`,
            });
          } catch (error) {
            console.error('Auto-sync failed:', error);
            toast({
              title: 'Sync Failed',
              description: 'Connected successfully, but initial sync failed. Try clicking "Sync Now".',
              variant: 'destructive',
            });
          }
        }, 2000);
      }
    }

    if (error) {
      // Clear the URL parameter
      setSearchParams({});
      
      let errorMessage = 'An error occurred during calendar connection';
      switch (error) {
        case 'access_denied':
          errorMessage = 'Calendar connection was cancelled';
          break;
        case 'token_exchange_failed':
          errorMessage = 'Failed to complete Google authentication';
          break;
        case 'database_error':
          errorMessage = 'Failed to save calendar connection';
          break;
        case 'server_error':
          errorMessage = 'Server error during calendar connection';
          break;
      }

      toast({
        title: 'Connection Failed',
        description: errorMessage,
        variant: 'destructive',
      });
    }
  }, [connected, error, searchParams, setSearchParams, session?.access_token]);

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-background to-muted/20">
      <div className="container mx-auto p-6 space-y-8">
        <PageHeader 
          icon={CalendarIcon}
          title="Calendar"
          description="Manage your calendar integrations and view all your events in one place"
        />

        {/* Tabs */}
        <div className="max-w-7xl mx-auto">
          <Tabs defaultValue="projects" className="space-y-8">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="projects">
                Projects Calendar
              </TabsTrigger>
              <TabsTrigger value="events">
                External Events
              </TabsTrigger>
            </TabsList>
            
            <TabsContent value="projects" className="space-y-6">
              <ProjectCalendar />
            </TabsContent>
            
            <TabsContent value="events" className="space-y-6">
              <div className="grid gap-8 xl:grid-cols-4">
                <div className="xl:col-span-1">
                  <div className="bg-gradient-to-br from-card to-card/50 rounded-xl border shadow-lg p-6">
                    <CalendarConnect />
                  </div>
                </div>
                <div className="xl:col-span-3">
                  <div className="bg-gradient-to-br from-card to-card/50 rounded-xl border shadow-lg p-6">
                    <UnifiedCalendar />
                  </div>
                </div>
              </div>
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </div>
  );
}