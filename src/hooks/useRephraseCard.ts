import { useMutation } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';

export const useRephraseCard = () => {
  const { toast } = useToast();

  const rephraseCard = useMutation({
    mutationFn: async ({ 
      cardId, 
      rephraseType = 'question' 
    }: { 
      cardId: string; 
      rephraseType?: 'question' | 'both';
    }) => {
      const { data, error } = await supabase.functions.invoke('rephrase-study-card', {
        body: { cardId, rephraseType },
      });

      if (error) throw error;
      return data;
    },
    onError: (error: any) => {
      console.error('Error rephrasing card:', error);
      toast({
        title: 'Rephrase failed',
        description: error.message || 'Failed to rephrase card. Please try again.',
        variant: 'destructive',
      });
    },
  });

  return {
    rephraseCard,
    isRephrasing: rephraseCard.isPending,
  };
};