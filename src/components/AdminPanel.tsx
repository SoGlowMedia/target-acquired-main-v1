import React, { useState } from 'react';
import { useAuth } from '@/contexts/AuthProvider';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from '@/hooks/use-toast';
import { Shield, UserPlus, Mail } from 'lucide-react';

export const AdminPanel: React.FC = () => {
  const { user, profile } = useAuth();
  const [targetEmail, setTargetEmail] = useState('');
  const [loading, setLoading] = useState(false);

  // Check if user is admin using proper admin system
  const [isAdmin, setIsAdmin] = useState(false);
  
  React.useEffect(() => {
    const checkAdminStatus = async () => {
      try {
        const { data, error } = await supabase.rpc('is_admin');
        if (!error) {
          setIsAdmin(data);
        }
      } catch (error) {
        console.error('Error checking admin status:', error);
      }
    };
    
    if (user) {
      checkAdminStatus();
    }
  }, [user]);
  
  if (!isAdmin) {
    return null;
  }

  const handleGrantAccess = async () => {
    if (!targetEmail.trim()) {
      toast({
        title: "Error",
        description: "Please enter a valid email address.",
        variant: "destructive",
      });
      return;
    }

    setLoading(true);
    
    try {
      console.log('[CLIENT] Invoking admin-grant-access with:', { email: targetEmail.trim() });
      
      const { data, error } = await supabase.functions.invoke('admin-grant-access', {
        body: { email: targetEmail.trim() }
      });

      console.log('[CLIENT] admin-grant-access response:', { data, error });

      if (error) {
        console.error('[CLIENT] Function error details:', {
          name: error.name,
          message: error.message,
          cause: error.cause,
          stack: error.stack
        });
        throw error;
      }

      if (data && data.success) {
        toast({
          title: "Access Granted",
          description: `Successfully granted free access to ${targetEmail}`,
        });
        setTargetEmail('');
      } else {
        throw new Error(data?.error || 'Failed to grant access');
      }
    } catch (error: any) {
      console.error('[CLIENT] Error granting access:', {
        error,
        name: error?.name,
        message: error?.message,
        cause: error?.cause,
        stack: error?.stack
      });
      
      // Try direct fetch as fallback for diagnosis
      if (error?.name === 'FunctionsFetchError') {
        console.log('[CLIENT] Attempting direct fetch fallback...');
        try {
          const session = await supabase.auth.getSession();
          const response = await fetch(`https://feahugamyuccmcrdrzgq.supabase.co/functions/v1/admin-grant-access`, {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${session.data.session?.access_token}`,
              'Content-Type': 'application/json',
              'apikey': 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZlYWh1Z2FteXVjY21jcmRyemdxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTU3MTgzNjIsImV4cCI6MjA3MTI5NDM2Mn0._QuCoUb41l-EjD8xgmCLyl3zfF9BNG2yohzpwDxVR18'
            },
            body: JSON.stringify({ email: targetEmail.trim() })
          });
          console.log('[CLIENT] Direct fetch response:', response.status, response.statusText);
          const fallbackData = await response.text();
          console.log('[CLIENT] Direct fetch data:', fallbackData);
        } catch (fallbackError) {
          console.error('[CLIENT] Direct fetch also failed:', fallbackError);
        }
      }
      
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to grant access. Please try again.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  // Test function to ping edge functions
  const handlePing = async () => {
    try {
      console.log('[CLIENT] Testing edge function reachability...');
      const { data, error } = await supabase.functions.invoke('admin-ping');
      console.log('[CLIENT] Ping response:', { data, error });
      
      if (error) {
        console.error('[CLIENT] Ping error:', error);
        toast({
          title: "Connection Test Failed",
          description: "Edge functions may not be reachable",
          variant: "destructive",
        });
      } else {
        toast({
          title: "Connection Test Passed",
          description: "Edge functions are reachable",
        });
      }
    } catch (error) {
      console.error('[CLIENT] Ping failed:', error);
      toast({
        title: "Connection Test Failed", 
        description: "Edge functions may not be reachable",
        variant: "destructive",
      });
    }
  };

  return (
    <Card className="border-primary bg-primary/5">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Shield className="h-5 w-5 text-primary" />
          Admin Panel
        </CardTitle>
        <div className="mt-2">
          <Button 
            variant="outline" 
            size="sm" 
            onClick={handlePing}
            className="text-xs"
          >
            Test Connection
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="target-email">Grant Free Access to User</Label>
          <div className="flex gap-2">
            <Input
              id="target-email"
              type="email"
              placeholder="Enter user's email address"
              value={targetEmail}
              onChange={(e) => setTargetEmail(e.target.value)}
              disabled={loading}
            />
            <Button
              onClick={handleGrantAccess}
              disabled={loading || !targetEmail.trim()}
              size="sm"
            >
              <UserPlus className="h-4 w-4 mr-2" />
              Grant Access
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            This will grant permanent free access to the specified user, bypassing trial and subscription requirements.
          </p>
        </div>
      </CardContent>
    </Card>
  );
};