import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';

export interface StudySet {
  id: string;
  user_id: string;
  title: string;
  description?: string;
  concept_tags: string[];
  source_note_ids: string[];
  created_at: string;
  updated_at: string;
}

export interface StudyCard {
  id: string;
  study_set_id: string;
  card_type: 'flashcard' | 'qa' | 'cloze' | 'multiple_choice' | 'typed_answer';
  concept: string;
  question: string;
  answer: string;
  explanation?: string;
  difficulty: 'easy' | 'medium' | 'hard';
  source_note_id?: string;
  options?: any; // JSONB for multiple choice options
  acceptable_answers?: string[]; // For typed answers
  created_at: string;
}

export interface StudyCardWithSRS extends StudyCard {
  srs_data?: {
    ease_factor: number;
    interval_days: number;
    repetitions: number;
    next_review_date: string;
  };
}

export const useStudySets = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: studySets, isLoading, error } = useQuery({
    queryKey: ['study-sets'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('study_sets')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;
      return data as StudySet[];
    },
  });

  const generateStudySet = useMutation({
    mutationFn: async ({ noteIds, customPrompt }: { noteIds: string[]; customPrompt?: string }) => {
      const { data, error } = await supabase.functions.invoke('generate-study-set', {
        body: { noteIds, customPrompt },
      });

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['study-sets'] });
      toast({
        title: 'Study set generated',
        description: 'Your new study set has been created successfully.',
      });
    },
    onError: (error: any) => {
      console.error('Error generating study set:', error);
      
      // Extract more detailed error information
      let errorMessage = 'Failed to generate study set. Please try again.';
      if (error?.message) {
        errorMessage = error.message;
      } else if (typeof error === 'string') {
        errorMessage = error;
      } else if (error?.details) {
        errorMessage = `${error.message || 'Generation failed'}: ${error.details}`;
      }
      
      toast({
        title: 'Generation failed',
        description: errorMessage,
        variant: 'destructive',
      });
    },
  });

  const deleteStudySet = useMutation({
    mutationFn: async (studySetId: string) => {
      const { error } = await supabase
        .from('study_sets')
        .delete()
        .eq('id', studySetId);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['study-sets'] });
      toast({
        title: 'Study set deleted',
        description: 'The study set has been removed.',
      });
    },
    onError: (error: any) => {
      console.error('Error deleting study set:', error);
      toast({
        title: 'Delete failed',
        description: 'Failed to delete study set. Please try again.',
        variant: 'destructive',
      });
    },
  });

  return {
    studySets: studySets || [],
    isLoading,
    error,
    generateStudySet,
    deleteStudySet,
    isGenerating: generateStudySet.isPending,
  };
};

type UseStudyCardsOptions = {
  conceptKeys?: string[];
};

export const useStudyCards = (studySetId?: string, opts: UseStudyCardsOptions = {}) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { conceptKeys } = opts;

  const { data: cards, isLoading, error } = useQuery({
    queryKey: ['study-cards', studySetId, conceptKeys?.join('|') || 'all'],
    queryFn: async () => {
      if (!studySetId) return [];

      let query = supabase
        .from('study_cards')
        .select(`
          *,
          srs_data:study_card_srs(
            ease_factor,
            interval_days,
            repetitions,
            next_review_date
          )
        `)
        .eq('study_set_id', studySetId);

      // Apply concept filter if provided
      if (Array.isArray(conceptKeys) && conceptKeys.length > 0) {
        query = query.in('concept', conceptKeys);
      }

      const { data, error } = await query.order('created_at', { ascending: true });

      if (error) throw error;
      return (data || []).map(card => ({
        ...card,
        srs_data: card.srs_data?.[0] // Take the first (and should be only) SRS record
      })) as StudyCardWithSRS[];
    },
    enabled: !!studySetId,
  });

  const reviewCard = useMutation({
    mutationFn: async ({ 
      cardId, 
      qualityRating, 
      responseTime,
      userAnswer
    }: { 
      cardId: string; 
      qualityRating: number; 
      responseTime?: number;
      userAnswer?: any; // JSONB data for what user actually answered
    }) => {
      const { data, error } = await supabase.functions.invoke('review-study-card', {
        body: { cardId, qualityRating, responseTime, userAnswer },
      });

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['study-cards', studySetId] });
      queryClient.invalidateQueries({ queryKey: ['review-queue'] });
      // Refresh KPIs immediately after a review
      queryClient.invalidateQueries({ queryKey: ['study-insights'] });
    },
    onError: (error: any) => {
      console.error('Error reviewing card:', error);
      toast({
        title: 'Review failed',
        description: error.message || 'Failed to record review. Please try again.',
        variant: 'destructive',
      });
    },
  });

  return {
    cards: cards || [],
    isLoading,
    error,
    reviewCard,
    isReviewing: reviewCard.isPending,
  };
};

export const useReviewQueue = () => {
  const { data: reviewQueue, isLoading, error } = useQuery({
    queryKey: ['review-queue'],
    queryFn: async () => {
      const today = new Date().toISOString().split('T')[0];
      
      const { data, error } = await supabase
        .from('study_card_srs')
        .select(`
          *,
          card:study_cards(*)
        `)
        .lte('next_review_date', today)
        .order('next_review_date', { ascending: true });

      if (error) throw error;
      return data;
    },
  });

  return {
    reviewQueue: reviewQueue || [],
    isLoading,
    error,
    totalReviews: reviewQueue?.length || 0,
  };
};
