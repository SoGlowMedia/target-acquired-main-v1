import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { Input } from '@/components/ui/input';
import { 
  Eye, 
  EyeOff, 
  ChevronLeft, 
  ChevronRight, 
  RotateCcw,
  CheckCircle,
  XCircle,
  Brain,
  Clock,
  Shuffle,
  Type
} from 'lucide-react';
import { useStudyCards, StudyCardWithSRS } from '@/hooks/useStudySets';
import { useRephraseCard } from '@/hooks/useRephraseCard';
import { logStudyTime } from '@/lib/timerService';
import { supabase } from '@/integrations/supabase/client';

interface StudySessionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  studySetId: string;
  conceptKeys?: string[]; // NEW: optional filter for weak concepts
}

export const StudySessionDialog: React.FC<StudySessionDialogProps> = ({
  open,
  onOpenChange,
  studySetId,
  conceptKeys,
}) => {
  const { cards, isLoading, reviewCard, isReviewing } = useStudyCards(studySetId, { conceptKeys });
  const { rephraseCard, isRephrasing } = useRephraseCard();
  const [currentCardIndex, setCurrentCardIndex] = useState(0);
  const [showAnswer, setShowAnswer] = useState(false);
  const [sessionStartTime, setSessionStartTime] = useState<number>(0);
  const [cardStartTime, setCardStartTime] = useState<number>(0);
  const [userAnswer, setUserAnswer] = useState<string>('');
  const [selectedOption, setSelectedOption] = useState<string>('');
  const [isRephrasedCard, setIsRephrasedCard] = useState(false);
  const [rephrasedContent, setRephrasedContent] = useState<{question?: string; answer?: string}>({});

  useEffect(() => {
    if (open && cards.length > 0) {
      setSessionStartTime(Date.now());
      setCardStartTime(Date.now());
      setCurrentCardIndex(0);
      setShowAnswer(false);
    }
  }, [open, cards.length]);

  useEffect(() => {
    setCardStartTime(Date.now());
    setShowAnswer(false);
    setUserAnswer('');
    setSelectedOption('');
    setIsRephrasedCard(false);
    setRephrasedContent({});
  }, [currentCardIndex]);

  const currentCard = cards[currentCardIndex];
  const progress = cards.length > 0 ? ((currentCardIndex + 1) / cards.length) * 100 : 0;

  const handleRevealAnswer = () => {
    setShowAnswer(true);
  };

  const handleShuffleCard = async () => {
    if (!currentCard) return;

    try {
      const result = await rephraseCard.mutateAsync({
        cardId: currentCard.id,
        rephraseType: 'question'
      });

      setRephrasedContent({
        question: result.rephrasedQuestion,
        answer: result.originalAnswer || currentCard.answer
      });
      setIsRephrasedCard(true);
    } catch (error) {
      console.error('Failed to rephrase card:', error);
    }
  };

  const displayQuestion = isRephrasedCard ? rephrasedContent.question : currentCard?.question;
  const displayAnswer = isRephrasedCard ? rephrasedContent.answer : currentCard?.answer;

  const handleQualityRating = async (rating: number) => {
    if (!currentCard || !showAnswer) return;

    const responseTime = Date.now() - cardStartTime;
    
    // Prepare user answer data for different card types
    let answerData: any = null;
    if (currentCard.card_type === 'multiple_choice' && selectedOption) {
      answerData = { selected_option: selectedOption };
    } else if (currentCard.card_type === 'typed_answer' && userAnswer.trim()) {
      answerData = { typed_answer: userAnswer.trim() };
    }
    
    try {
      await reviewCard.mutateAsync({
        cardId: currentCard.id,
        qualityRating: rating,
        responseTime,
        userAnswer: answerData,
      });

      // Move to next card or close dialog
      if (currentCardIndex < cards.length - 1) {
        setCurrentCardIndex(prev => prev + 1);
      } else {
        // Log study session time before closing
        const totalSessionMinutes = Math.round((Date.now() - sessionStartTime) / 60000);
        
        try {
          // Log the study session (we'll need study set info)
          const { data: studySet, error: studySetError } = await supabase
            .from('study_sets')
            .select('default_project_id, default_milestone_id')
            .eq('id', studySetId)
            .single();
          
          if (!studySetError && studySet?.default_project_id && totalSessionMinutes > 0) {
            await logStudyTime(
              studySetId,
              studySet.default_project_id,
              studySet.default_milestone_id,
              totalSessionMinutes
            );
          }
        } catch (error) {
          console.error('Failed to log study time:', error);
        }
        
        onOpenChange(false);
      }
    } catch (error) {
      console.error('Failed to record review:', error);
    }
  };

  const handlePrevious = () => {
    if (currentCardIndex > 0) {
      setCurrentCardIndex(prev => prev - 1);
    }
  };

  const handleNext = () => {
    if (currentCardIndex < cards.length - 1) {
      setCurrentCardIndex(prev => prev + 1);
    }
  };

  const handleRestart = () => {
    setCurrentCardIndex(0);
    setShowAnswer(false);
    setSessionStartTime(Date.now());
    setCardStartTime(Date.now());
  };

  const getDifficultyColor = (difficulty: string) => {
    switch (difficulty) {
      case 'easy': return 'bg-green-100 text-green-800';
      case 'medium': return 'bg-yellow-100 text-yellow-800';
      case 'hard': return 'bg-red-100 text-red-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const getCardTypeLabel = (type: string) => {
    switch (type) {
      case 'flashcard': return 'Flashcard';
      case 'qa': return 'Q&A';
      case 'cloze': return 'Fill in the Blank';
      case 'multiple_choice': return 'Multiple Choice';
      case 'typed_answer': return 'Type Answer';
      default: return type;
    }
  };

  const renderQuestionInterface = () => {
    if (!currentCard) return null;

    if (currentCard.card_type === 'multiple_choice' && currentCard.options) {
      const options = Array.isArray(currentCard.options) 
        ? currentCard.options 
        : Object.values(currentCard.options as Record<string, any>);

      return (
        <div className="space-y-3">
          <h4 className="font-medium mb-3">Question:</h4>
          <p className="text-lg leading-relaxed mb-4">{displayQuestion}</p>
          
          <div className="space-y-2">
            {options.map((option: string, index: number) => (
              <Button
                key={index}
                variant={selectedOption === option ? 'default' : 'outline'}
                className="w-full justify-start"
                onClick={() => setSelectedOption(option)}
                disabled={showAnswer}
              >
                {String.fromCharCode(65 + index)}. {option}
              </Button>
            ))}
          </div>
        </div>
      );
    }

    if (currentCard.card_type === 'typed_answer') {
      return (
        <div className="space-y-3">
          <h4 className="font-medium mb-2">Question:</h4>
          <p className="text-lg leading-relaxed mb-4">{displayQuestion}</p>
          
          <div className="space-y-2">
            <Input
              placeholder="Type your answer here..."
              value={userAnswer}
              onChange={(e) => setUserAnswer(e.target.value)}
              disabled={showAnswer}
              className="w-full"
            />
            {userAnswer.trim() && !showAnswer && (
              <p className="text-sm text-muted-foreground">
                Press "Reveal Answer" when you're ready to check your response
              </p>
            )}
          </div>
        </div>
      );
    }

    // Default flashcard/Q&A interface
    return (
      <div>
        <h4 className="font-medium mb-2">Question:</h4>
        <p className="text-lg leading-relaxed">{displayQuestion}</p>
      </div>
    );
  };

  if (isLoading) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-4 w-64" />
          </DialogHeader>
          <div className="space-y-4">
            <Skeleton className="h-2 w-full" />
            <Card>
              <CardHeader>
                <Skeleton className="h-6 w-3/4" />
              </CardHeader>
              <CardContent>
                <Skeleton className="h-20 w-full" />
              </CardContent>
            </Card>
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  if (!cards || cards.length === 0) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>No Study Cards</DialogTitle>
            <DialogDescription>
              This study set doesn't have any cards yet.
            </DialogDescription>
          </DialogHeader>
          <Button onClick={() => onOpenChange(false)}>Close</Button>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center space-x-2">
            <Brain className="w-5 h-5" />
            <span>Study Session</span>
          </DialogTitle>
          <DialogDescription>
            Card {currentCardIndex + 1} of {cards.length}
            {Array.isArray(conceptKeys) && conceptKeys.length > 0 && (
              <div className="text-xs text-muted-foreground mt-1">
                Focusing on weak concepts ({conceptKeys.length})
              </div>
            )}
          </DialogDescription>
        </DialogHeader>

        {/* Progress Bar */}
        <div className="space-y-2">
          <div className="flex justify-between text-sm text-muted-foreground">
            <span>Progress</span>
            <span>{Math.round(progress)}%</span>
          </div>
          <Progress value={progress} className="h-2" />
        </div>

        {/* Study Card */}
        <Card className="min-h-[300px]">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Badge variant="outline">
                  {getCardTypeLabel(currentCard.card_type)}
                </Badge>
                <Badge className={getDifficultyColor(currentCard.difficulty)}>
                  {currentCard.difficulty}
                </Badge>
                {isRephrasedCard && (
                  <Badge variant="secondary" className="bg-blue-100 text-blue-800">
                    <Shuffle className="w-3 h-3 mr-1" />
                    Shuffled
                  </Badge>
                )}
              </div>
              <div className="flex items-center space-x-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleShuffleCard}
                  disabled={isRephrasing || showAnswer}
                >
                  <Shuffle className="w-4 h-4" />
                </Button>
                <div className="flex items-center space-x-1 text-sm text-muted-foreground">
                  <Clock className="w-4 h-4" />
                  <span>{Math.round((Date.now() - cardStartTime) / 1000)}s</span>
                </div>
              </div>
            </div>
            <CardTitle className="text-lg">{currentCard.concept}</CardTitle>
            {/* Concept Status Hint */}
            {currentCard.srs_data && (
              <div className="text-sm text-muted-foreground">
                {currentCard.srs_data.ease_factor < 2.0 && (
                  <div className="flex items-center space-x-1 text-yellow-600">
                    <Brain className="w-3 h-3" />
                    <span>This concept needs extra practice</span>
                  </div>
                )}
                {currentCard.srs_data.interval_days >= 21 && (
                  <div className="flex items-center space-x-1 text-green-600">
                    <Brain className="w-3 h-3" />
                    <span>Well-learned concept - keep it fresh!</span>
                  </div>
                )}
              </div>
            )}
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Question Interface */}
            {renderQuestionInterface()}

            {/* Answer Section */}
            {!showAnswer ? (
              <div className="flex justify-center py-8">
                <Button 
                  onClick={handleRevealAnswer}
                  variant="outline"
                  size="lg"
                  className="space-x-2"
                  disabled={currentCard.card_type === 'multiple_choice' && !selectedOption}
                >
                  <Eye className="w-5 h-5" />
                  <span>Reveal Answer</span>
                </Button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="border-t pt-4">
                  <h4 className="font-medium mb-2">Correct Answer:</h4>
                  <p className="text-lg leading-relaxed mb-3">{displayAnswer}</p>
                  
                  {/* Show user's answer for comparison */}
                  {currentCard.card_type === 'multiple_choice' && selectedOption && (
                    <div className="bg-muted/50 rounded-lg p-3 mb-3">
                      <p className="text-sm">
                        <strong>Your answer:</strong> {selectedOption}
                      </p>
                    </div>
                  )}
                  
                  {currentCard.card_type === 'typed_answer' && userAnswer.trim() && (
                    <div className="bg-muted/50 rounded-lg p-3 mb-3">
                      <p className="text-sm">
                        <strong>Your answer:</strong> {userAnswer}
                      </p>
                    </div>
                  )}
                  
                  {currentCard.explanation && (
                    <div className="bg-muted/50 rounded-lg p-3">
                      <p className="text-sm text-muted-foreground">
                        <strong>Explanation:</strong> {currentCard.explanation}
                      </p>
                    </div>
                  )}
                </div>

                {/* Quality Rating Buttons */}
                <div className="space-y-3">
                  <div className="text-center">
                    <p className="text-sm font-medium">How well did you know this?</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      Response time: {Math.round((Date.now() - cardStartTime) / 1000)}s
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      onClick={() => handleQualityRating(1)}
                      disabled={isReviewing}
                      variant="outline"
                      className="text-red-600 border-red-200 hover:bg-red-50"
                    >
                      <XCircle className="w-4 h-4 mr-2" />
                      Didn't Know
                    </Button>
                    <Button
                      onClick={() => handleQualityRating(3)}
                      disabled={isReviewing}
                      variant="outline"
                      className="text-yellow-600 border-yellow-200 hover:bg-yellow-50"
                    >
                      <RotateCcw className="w-4 h-4 mr-2" />
                      Partially
                    </Button>
                    <Button
                      onClick={() => handleQualityRating(4)}
                      disabled={isReviewing}
                      variant="outline"
                      className="text-blue-600 border-blue-200 hover:bg-blue-50"
                    >
                      <CheckCircle className="w-4 h-4 mr-2" />
                      Knew It
                    </Button>
                    <Button
                      onClick={() => handleQualityRating(5)}
                      disabled={isReviewing}
                      variant="outline"
                      className="text-green-600 border-green-200 hover:bg-green-50"
                    >
                      <CheckCircle className="w-4 h-4 mr-2" />
                      Easy!
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Navigation */}
        <div className="flex justify-between items-center">
          <div className="space-x-2">
            <Button
              variant="outline"
              onClick={handlePrevious}
              disabled={currentCardIndex === 0}
            >
              <ChevronLeft className="w-4 h-4 mr-1" />
              Previous
            </Button>
            <Button
              variant="outline"
              onClick={handleNext}
              disabled={currentCardIndex === cards.length - 1}
            >
              Next
              <ChevronRight className="w-4 h-4 ml-1" />
            </Button>
          </div>
          
          <Button variant="outline" onClick={handleRestart}>
            <RotateCcw className="w-4 h-4 mr-2" />
            Restart
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};