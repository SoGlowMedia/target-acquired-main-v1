import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export interface ConceptMastery {
  user_id: string;
  study_set_id: string;
  concept_key: string;
  original_concept: string;
  total_cards: number;
  total_reviews: number;
  last_7_correct_rate: number;
  last_30_correct_rate: number;
  avg_ease_factor: number;
  avg_interval_days: number;
  avg_response_time_ms: number;
  leech_score: number;
  status: 'new' | 'learning' | 'reviewing' | 'mastered';
  first_seen_at: string;
  last_reviewed_at?: string;
}

export interface StudyInsights {
  set_insights?: {
    study_set_id: string;
    total_concepts: number;
    learned_concepts: number;
    needs_work_concepts: number;
    mastery_rate: number;
    top_weak_concepts: ConceptMastery[];
    weak_concept_keys: string[];
  };
  global_insights: {
    total_concepts: number;
    learned_concepts: number;
    needs_work_concepts: number;
    mastery_rate: number;
    top_weak_concepts: ConceptMastery[];
    leech_concepts: ConceptMastery[];
    weak_concept_keys: string[];
  };
}

export const useStudyInsights = (studySetId?: string) => {
  const { data: insights, isLoading, error } = useQuery({
    queryKey: ['study-insights', studySetId],
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke('get-study-insights', {
        body: studySetId ? { study_set_id: studySetId } : {},
      });

      if (error) throw error;
      // Normalize payload shape: supports both { insights: { ... } } and direct object
      if (process.env.NODE_ENV !== 'production') {
        try { console.debug('[useStudyInsights] raw payload', data); } catch {}
      }
      const raw = data as any;
      const normalized = raw?.insights ?? raw;
      return normalized as StudyInsights;
    },
  });

  return {
    insights,
    isLoading,
    error,
    setInsights: insights?.set_insights,
    globalInsights: insights?.global_insights,
  };
};

export const useConceptMastery = (studySetId?: string) => {
  const { data: concepts, isLoading, error } = useQuery({
    queryKey: ['concept-mastery', studySetId],
    queryFn: async () => {
      // Use the secure function instead of direct view access
      const { data, error } = await supabase.rpc('get_concept_mastery_secure', {
        p_study_set_id: studySetId || null
      });
      
      if (error) throw error;
      
      return data as ConceptMastery[];
    },
  });

  return {
    concepts: concepts || [],
    isLoading,
    error,
  };
};
