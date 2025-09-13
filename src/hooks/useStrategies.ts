import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useGuardedQuery } from '@/lib/guardedQuery';
import { useToast } from '@/hooks/use-toast';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { AIInsights } from './useAIInsights';

export interface Strategy {
  id: string;
  user_id: string;
  title: string;
  summary: string | null;
  insights: AIInsights;
  project_filters: Record<string, any>;
  tags: string[];
  created_at: string;
  updated_at: string;
}

export function useStrategies() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  // Fetch strategies
  const { data: strategies = [], loading, error, refetch } = useGuardedQuery(
    async () => {
      const { data, error } = await supabase
        .from('ai_strategies')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;
      return data.map((item: any) => ({
        ...item,
        insights: item.insights as AIInsights,
        project_filters: item.project_filters as Record<string, any>
      })) as Strategy[];
    },
    { deps: ['strategies'] }
  );

  // Save strategy mutation
  const saveStrategyMutation = useMutation({
    mutationFn: async ({
      title,
      summary,
      insights,
      projectFilters,
      tags = []
    }: {
      title: string;
      summary?: string;
      insights: AIInsights;
      projectFilters?: Record<string, any>;
      tags?: string[];
    }) => {
      const { data, error } = await supabase
        .from('ai_strategies')
        .insert({
          title,
          summary,
          insights: insights as any,
          project_filters: (projectFilters || {}) as any,
          tags,
          user_id: (await supabase.auth.getUser()).data.user?.id
        })
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['gq', 'strategies'] });
      toast({ title: 'Strategy saved successfully' });
    },
    onError: (error: any) => {
      toast({
        title: 'Failed to save strategy',
        description: error.message,
        variant: 'destructive'
      });
    }
  });

  // Delete strategy mutation
  const deleteStrategyMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('ai_strategies')
        .delete()
        .eq('id', id);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['gq', 'strategies'] });
      toast({ title: 'Strategy deleted successfully' });
    },
    onError: (error: any) => {
      toast({
        title: 'Failed to delete strategy',
        description: error.message,
        variant: 'destructive'
      });
    }
  });

  // Update strategy mutation
  const updateStrategyMutation = useMutation({
    mutationFn: async ({
      id,
      updates
    }: {
      id: string;
      updates: Partial<Pick<Strategy, 'title' | 'summary' | 'tags'>>;
    }) => {
      const { data, error } = await supabase
        .from('ai_strategies')
        .update(updates)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['gq', 'strategies'] });
      toast({ title: 'Strategy updated successfully' });
    },
    onError: (error: any) => {
      toast({
        title: 'Failed to update strategy',
        description: error.message,
        variant: 'destructive'
      });
    }
  });

  return {
    strategies,
    loading,
    error,
    refetch,
    saveStrategy: saveStrategyMutation.mutate,
    deleteStrategy: deleteStrategyMutation.mutate,
    updateStrategy: updateStrategyMutation.mutate,
    isLoading: saveStrategyMutation.isPending || deleteStrategyMutation.isPending || updateStrategyMutation.isPending
  };
}