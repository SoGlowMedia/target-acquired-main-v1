import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { type TaskRowWithPerformance } from './useTasksWithPerformance';

export interface ProjectData {
  project_title: string;
  project_color: string;
  status: string;
  est_minutes: number;
  actual_minutes: number;
  session_count: number;
  milestone_due_date: string | null;
  performance_status: string;
  days_remaining: number | null;
  progress_percent: number;
  required_daily_pace: number;
  current_pace: number;
  // Variance metrics for strategic insights
  variance_ratio: number;
  overrun_minutes: number;
  is_overrun: boolean;
  is_underrun: boolean;
}

export interface AIInsightRisk {
  title: string;
  description: string;
  severity: 'high' | 'medium' | 'low';
}

export interface AIInsightRecommendation {
  title: string;
  description: string;
  priority: 'high' | 'medium' | 'low';
}

export interface AIInsightWeeklyFocus {
  day: string;
  focus: string;
  tasks: string;
}

export interface AIInsightScenario {
  scenario: string;
  outcome: string;
  confidence: 'high' | 'medium' | 'low';
}

export interface AIInsights {
  summary: string;
  risks: AIInsightRisk[];
  recommendations: AIInsightRecommendation[];
  weeklyFocus: AIInsightWeeklyFocus[];
  scenarios: AIInsightScenario[];
}

export interface InsightRequest {
  successes: string;
  challenges: string;
  goalFocus: string;
  timeHorizon: string;
  projectData: ProjectData[];
}

export function useAIInsights() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const generateInsights = async (
    userInput: Omit<InsightRequest, 'projectData'>, 
    tasks: TaskRowWithPerformance[]
  ): Promise<AIInsights | null> => {
    setLoading(true);
    setError(null);

    try {
      // Transform task data to project data for AI analysis
      const projectData: ProjectData[] = tasks.map(task => {
        const est_minutes = task.est_minutes || 0;
        const actual_minutes = task.actual_minutes;
        const variance_ratio = est_minutes > 0 ? actual_minutes / est_minutes : 0;
        const overrun_minutes = Math.max(0, actual_minutes - est_minutes);
        
        return {
          project_title: task.project_title || 'Untitled Project',
          project_color: task.project_color || '#6366f1',
          status: task.status || 'todo',
          est_minutes,
          actual_minutes,
          session_count: task.session_count,
          milestone_due_date: task.milestone_due_date,
          performance_status: task.performance.status,
          days_remaining: task.performance.daysRemaining,
          progress_percent: task.performance.progressPercent,
          required_daily_pace: task.performance.requiredDailyPace,
          current_pace: task.performance.currentPace,
          // Variance metrics for strategic insights
          variance_ratio,
          overrun_minutes,
          is_overrun: variance_ratio >= 1.25 && actual_minutes >= 30,
          is_underrun: variance_ratio <= 0.6 && actual_minutes >= 30 && est_minutes > 0
        };
      });

      const payload: InsightRequest = {
        ...userInput,
        projectData
      };

      console.log('Calling analytics-insights with payload size:', JSON.stringify(payload).length);

      const { data, error: functionError } = await supabase.functions.invoke('analytics-insights', {
        body: payload
      });

      if (functionError) {
        console.error('Supabase function error:', functionError);
        
        // Try to extract more meaningful error message
        let errorMessage = 'Failed to generate insights';
        if (functionError.message) {
          errorMessage = functionError.message;
        } else if (functionError.context) {
          try {
            const context = JSON.parse(functionError.context);
            if (context.error) {
              errorMessage = context.error;
            }
          } catch {
            // Ignore parsing errors
          }
        }
        
        throw new Error(errorMessage);
      }

      if (data?.error) {
        console.error('Function returned error:', data.error);
        throw new Error(data.error);
      }

      if (!data?.insights) {
        console.error('No insights in response:', data);
        throw new Error('No insights received from AI');
      }

      return data.insights;

    } catch (err: any) {
      console.error('Error generating AI insights:', err);
      const errorMessage = err.message || 'Failed to generate insights';
      setError(errorMessage);
      return null;
    } finally {
      setLoading(false);
    }
  };

  return {
    generateInsights,
    loading,
    error
  };
}