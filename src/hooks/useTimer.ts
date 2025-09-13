import { useState, useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/hooks/use-toast';
import { startWorkSession, startBreakSession, endCurrentSession, getCurrentSession, getTodayMinutes } from '@/lib/timerService';
import { supabase } from '@/integrations/supabase/client';

export function useTimer() {
  const [currentSession, setCurrentSession] = useState<any>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [todayMinutes, setTodayMinutes] = useState(0);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const refreshSession = async () => {
    try {
      const session = await getCurrentSession();
      setCurrentSession(session);
      if (session) {
        const startTime = new Date(session.started_at);
        const now = new Date();
        setElapsedSeconds(Math.floor((now.getTime() - startTime.getTime()) / 1000));
      } else {
        setElapsedSeconds(0);
      }
    } catch (error) {
      console.error('Failed to refresh session:', error);
    }
  };

  const refreshTodayMinutes = async () => {
    try {
      const minutes = await getTodayMinutes();
      setTodayMinutes(minutes);
    } catch (error) {
      console.error('Failed to refresh today minutes:', error);
    }
  };

  useEffect(() => {
    refreshSession();
    refreshTodayMinutes();
    
    // Update elapsed time every second if there's an active session
    const interval = setInterval(() => {
      if (currentSession) {
        const startTime = new Date(currentSession.started_at);
        const now = new Date();
        setElapsedSeconds(Math.floor((now.getTime() - startTime.getTime()) / 1000));
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [currentSession?.id]);

  const startSession = async (
    projectId: string,
    milestoneId?: string,
    checklistId?: string,
    kind: 'work' | 'break' = 'work'
  ) => {
    try {
      if (kind === 'work') {
        if (!checklistId) {
          throw new Error('Please select a task to start a work session');
        }
        await startWorkSession(projectId, milestoneId || null, checklistId);
      } else {
        await startBreakSession(projectId);
      }
      
      await refreshSession();
      toast({
        title: 'Session started',
        description: `${kind === 'work' ? 'Work' : 'Break'} session has begun.`,
      });
    } catch (error) {
      toast({
        title: 'Failed to start session',
        description: error instanceof Error ? error.message : 'Unknown error',
        variant: 'destructive',
      });
    }
  };

  const endSession = async () => {
    try {
      // Get current session details first to capture checklist_item_id
      const currentSessionDetails = await getCurrentSession();
      const result = await endCurrentSession();
      
      if (result) {
        // Auto-update work status to 'doing' if session had duration and task isn't done
        if (currentSessionDetails?.checklist_item_id && result.duration_minutes > 0) {
          try {
            const { data: currentItem } = await supabase
              .from('checklist_items')
              .select('status')
              .eq('id', currentSessionDetails.checklist_item_id)
              .single();
            
            if (currentItem && currentItem.status !== 'done') {
              await supabase
                .from('checklist_items')
                .update({ status: 'doing' })
                .eq('id', currentSessionDetails.checklist_item_id);
            }
          } catch (error) {
            console.error('Failed to update work status:', error);
          }
        }
        
        toast({
          title: 'Session completed',
          description: `Session ended. Duration: ${result.duration_minutes} minutes.`,
        });
        await refreshSession();
        await refreshTodayMinutes();
        // Refresh project tree to update actual minutes
        queryClient.invalidateQueries({ queryKey: ['gq'] });
      }
    } catch (error) {
      toast({
        title: 'Failed to end session',
        description: error instanceof Error ? error.message : 'Unknown error',
        variant: 'destructive',
      });
    }
  };

  const formatTime = (seconds: number): string => {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes.toString().padStart(2, '0')}:${remainingSeconds.toString().padStart(2, '0')}`;
  };

  return {
    activeSession: currentSession,
    elapsedSeconds,
    todayMinutes,
    isActive: !!currentSession,
    startSession,
    endSession,
    formatTime,
    refreshSession,
    refreshTodayMinutes,
  };
}