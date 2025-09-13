import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Calendar, RefreshCw, Unlink, Clock, CheckCircle } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthProvider';
import { toast } from '@/hooks/use-toast';

interface Integration {
  id: string;
  service_name: string;
  is_active: boolean;
  last_sync_at: string | null;
  sync_status: string;
}

export function CalendarConnect() {
  const { session } = useAuth();
  const [integration, setIntegration] = useState<Integration | null>(null);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    if (session?.user) {
      fetchIntegration();
    }
  }, [session?.user]);

  const fetchIntegration = async () => {
    try {
      const { data, error } = await supabase.rpc('get_integration_status');
      if (error) throw error;
      
      const googleCalIntegration = data?.find((int: Integration) => int.service_name === 'google_calendar');
      setIntegration(googleCalIntegration || null);
    } catch (error) {
      console.error('Error fetching integration:', error);
    }
  };

  const handleConnect = async () => {
    if (!session?.user) return;
    
    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke('calendar-oauth-start');
      
      if (error) throw error;
      if (data?.url) {
        window.location.href = data.url;
      }
    } catch (error) {
      console.error('Error starting OAuth:', error);
      toast({
        title: 'Connection Failed',
        description: 'Unable to start Google Calendar connection. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSync = async () => {
    if (!session?.user) return;
    
    setSyncing(true);
    try {
      const { data, error } = await supabase.functions.invoke('calendar-sync');
      
      if (error) throw error;
      
      toast({
        title: 'Sync Complete',
        description: `Imported ${data?.imported || 0} events, updated ${data?.updated || 0} events.`,
      });
      
      await fetchIntegration();
    } catch (error) {
      console.error('Error syncing calendar:', error);
      toast({
        title: 'Sync Failed',
        description: 'Unable to sync Google Calendar. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setSyncing(false);
    }
  };

  const handleDisconnect = async () => {
    if (!session?.user) return;
    
    setLoading(true);
    try {
      const { error } = await supabase.functions.invoke('calendar-disconnect');
      
      if (error) throw error;
      
      toast({
        title: 'Disconnected',
        description: 'Google Calendar has been disconnected successfully.',
      });
      
      setIntegration(null);
    } catch (error) {
      console.error('Error disconnecting calendar:', error);
      toast({
        title: 'Disconnect Failed',
        description: 'Unable to disconnect Google Calendar. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  const isConnected = integration?.is_active;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center space-x-2">
          <Calendar className="h-5 w-5" />
          <span>Google Calendar</span>
        </CardTitle>
        <CardDescription>
          Connect your Google Calendar to sync events with your projects
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {isConnected ? (
          <>
            <div className="flex items-center space-x-2">
              <Badge variant="default" className="flex items-center space-x-1">
                <CheckCircle className="h-3 w-3" />
                <span>Connected</span>
              </Badge>
              {integration?.last_sync_at && (
                <span className="text-sm text-muted-foreground">
                  Last synced: {new Date(integration.last_sync_at).toLocaleString()}
                </span>
              )}
            </div>
            
            <div className="flex space-x-2">
              <Button
                onClick={handleSync}
                disabled={syncing}
                variant="outline"
                size="sm"
              >
                {syncing ? (
                  <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="mr-2 h-4 w-4" />
                )}
                Sync Now
              </Button>
              
              <Button
                onClick={handleDisconnect}
                disabled={loading}
                variant="outline"
                size="sm"
              >
                <Unlink className="mr-2 h-4 w-4" />
                Disconnect
              </Button>
            </div>
          </>
        ) : (
          <div className="space-y-4">
            <Alert>
              <Calendar className="h-4 w-4" />
              <AlertDescription>
                Connect your Google Calendar to automatically sync events and see your schedule alongside project tasks.
              </AlertDescription>
            </Alert>
            
            <Button
              onClick={handleConnect}
              disabled={loading}
              className="w-full"
            >
              {loading ? (
                <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Calendar className="mr-2 h-4 w-4" />
              )}
              Connect Google Calendar
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}