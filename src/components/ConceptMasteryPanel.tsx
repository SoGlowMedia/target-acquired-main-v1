import React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Brain, Target, TrendingDown, CheckCircle, AlertTriangle } from 'lucide-react';
import { useStudyInsights, ConceptMastery } from '@/hooks/useStudyInsights';

interface ConceptMasteryPanelProps {
  studySetId?: string;
  showGlobalInsights?: boolean;
  onFocusWeakConcepts?: (opts: { studySetId?: string; conceptKeys: string[] }) => void;
  onPracticeConcept?: (opts: { studySetId?: string; conceptKey: string }) => void;
}

export const ConceptMasteryPanel: React.FC<ConceptMasteryPanelProps> = ({
  studySetId,
  showGlobalInsights = false,
  onFocusWeakConcepts,
  onPracticeConcept,
}) => {
  const { insights, isLoading, setInsights, globalInsights } = useStudyInsights(studySetId);

  const displayInsights = showGlobalInsights ? globalInsights : setInsights;

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-4 w-64" />
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex space-x-4">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
          <Skeleton className="h-24 w-full" />
        </CardContent>
      </Card>
    );
  }

  if (!displayInsights) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <Brain className="w-5 h-5" />
            <span>
              {showGlobalInsights ? 'Global Concept Mastery' : 'Concept Mastery'}
            </span>
          </CardTitle>
          <CardDescription>
            {showGlobalInsights 
              ? 'Your overall learning progress across all study sets'
              : 'Track your understanding of key concepts in this study set'
            }
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col items-center justify-center py-8">
          <Brain className="w-8 h-8 text-muted-foreground mb-3" />
          <p className="text-sm text-muted-foreground text-center">
            {showGlobalInsights 
              ? 'Study some cards to see your global concept mastery insights'
              : 'Complete some study sessions to see concept mastery for this set'
            }
          </p>
        </CardContent>
      </Card>
    );
  }

  const masteryPercentage = Math.round(displayInsights.mastery_rate * 100);

  const getStatusColor = (status: ConceptMastery['status']) => {
    switch (status) {
      case 'mastered': return 'bg-green-100 text-green-800';
      case 'reviewing': return 'bg-blue-100 text-blue-800';
      case 'learning': return 'bg-yellow-100 text-yellow-800';
      case 'new': return 'bg-gray-100 text-gray-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const getStatusIcon = (status: ConceptMastery['status']) => {
    switch (status) {
      case 'mastered': return <CheckCircle className="w-4 h-4" />;
      case 'reviewing': return <Brain className="w-4 h-4" />;
      case 'learning': return <Target className="w-4 h-4" />;
      case 'new': return <AlertTriangle className="w-4 h-4" />;
      default: return <Brain className="w-4 h-4" />;
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center space-x-2">
          <Brain className="w-5 h-5" />
          <span>
            {showGlobalInsights ? 'Global Concept Mastery' : 'Concept Mastery'}
          </span>
        </CardTitle>
        <CardDescription>
          {showGlobalInsights 
            ? 'Your overall learning progress across all study sets'
            : 'Track your understanding of key concepts in this study set'
          }
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Mastery Overview */}
        <div className="grid grid-cols-2 gap-4">
          <div className="text-center p-4 bg-green-50 rounded-lg">
            <div className="flex items-center justify-center space-x-2 mb-2">
              <CheckCircle className="w-5 h-5 text-green-600" />
              <span className="font-semibold text-green-600">Learned</span>
            </div>
            <div className="text-2xl font-bold text-green-700">
              {displayInsights.learned_concepts}
            </div>
            <div className="text-sm text-green-600">
              {masteryPercentage}% mastery rate
            </div>
          </div>

          <div className="text-center p-4 bg-yellow-50 rounded-lg">
            <div className="flex items-center justify-center space-x-2 mb-2">
              <TrendingDown className="w-5 h-5 text-yellow-600" />
              <span className="font-semibold text-yellow-600">Needs Work</span>
            </div>
            <div className="text-2xl font-bold text-yellow-700">
              {displayInsights.needs_work_concepts}
            </div>
            <div className="text-sm text-yellow-600">
              concepts to review
            </div>
          </div>
        </div>

        {/* Weak Concepts */}
        {displayInsights.top_weak_concepts && displayInsights.top_weak_concepts.length > 0 && (
          <div>
            <h4 className="font-medium mb-3 flex items-center space-x-2">
              <Target className="w-4 h-4" />
              <span>Concepts Needing Attention</span>
            </h4>
            <div className="space-y-2">
              {displayInsights.top_weak_concepts.slice(0, 5).map((concept, index) => (
                <div 
                  key={concept.concept_key} 
                  className="flex items-center justify-between p-3 bg-muted/50 rounded-lg"
                >
                  <div className="flex items-center space-x-3">
                    <div className="flex items-center space-x-2">
                      {getStatusIcon(concept.status)}
                      <span className="font-medium">{concept.original_concept}</span>
                    </div>
                    <Badge className={getStatusColor(concept.status)} variant="secondary">
                      {concept.status}
                    </Badge>
                  </div>
                  <div className="flex items-center space-x-2 text-sm text-muted-foreground">
                    <span>{Math.round(concept.last_7_correct_rate * 100)}% accuracy</span>
                    {concept.leech_score > 0 && (
                      <Badge variant="destructive" className="text-xs">
                        Difficult
                      </Badge>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Leech Concepts (Global Only) */}
        {showGlobalInsights && globalInsights?.leech_concepts && globalInsights.leech_concepts.length > 0 && (
          <div>
            <h4 className="font-medium mb-3 flex items-center space-x-2">
              <AlertTriangle className="w-4 h-4 text-red-500" />
              <span>Difficult Concepts</span>
            </h4>
            <div className="space-y-2">
              {globalInsights.leech_concepts.slice(0, 3).map((concept) => (
                <div 
                  key={concept.concept_key}
                  className="flex items-center justify-between p-3 bg-red-50 rounded-lg border border-red-100"
                >
                  <div className="flex items-center space-x-3">
                    <AlertTriangle className="w-4 h-4 text-red-500" />
                    <span className="font-medium">{concept.original_concept}</span>
                  </div>
                  <div className="flex items-center space-x-2 text-sm">
                    <Badge variant="destructive">
                      Leech Score: {concept.leech_score.toFixed(1)}
                    </Badge>
                    <Button 
                      size="sm" 
                      variant="outline"
                      onClick={() => {
                        const targetStudySetId = concept.study_set_id || studySetId;
                        if (targetStudySetId && concept.concept_key) {
                          onPracticeConcept?.({ studySetId: targetStudySetId, conceptKey: concept.concept_key });
                        }
                      }}
                    >
                      Practice
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Quick Actions */}
        {!showGlobalInsights && displayInsights?.needs_work_concepts > 0 && displayInsights.top_weak_concepts && displayInsights.top_weak_concepts.length > 0 && (
          <div className="pt-4 border-t">
            <Button 
              className="w-full" 
              variant="outline"
              onClick={() => {
                const keys = Array.isArray(displayInsights?.top_weak_concepts)
                  ? displayInsights.top_weak_concepts.map(c => c.concept_key).filter(Boolean)
                  : [];
                onFocusWeakConcepts?.({ studySetId, conceptKeys: keys });
              }}
            >
              <Target className="w-4 h-4 mr-2" />
              Focus on Weak Concepts
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
};