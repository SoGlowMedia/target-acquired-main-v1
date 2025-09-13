import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Plus, BookOpen, Clock, Target, Trash2, Brain } from 'lucide-react';
import { useStudySets, useReviewQueue } from '@/hooks/useStudySets';
import { CreateStudySetDialog } from '@/components/CreateStudySetDialog';
import { StudySessionDialog } from '@/components/StudySessionDialog';
import { ConceptMasteryPanel } from '@/components/ConceptMasteryPanel';
import { useStudySetSummary } from '@/hooks/useStudyTime';
import { StudySetTimeTag } from '@/components/StudySetTimeTag';

interface StudyTabProps {
  notes: any[];
}

export const StudyTab: React.FC<StudyTabProps> = ({ notes }) => {
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [selectedStudySet, setSelectedStudySet] = useState<string | null>(null);
  const [conceptKeys, setConceptKeys] = useState<string[]>([]);
  const { studySets, isLoading, deleteStudySet } = useStudySets();
  const { reviewQueue, totalReviews } = useReviewQueue();

  const handleDeleteStudySet = async (studySetId: string) => {
    if (confirm('Are you sure you want to delete this study set? This action cannot be undone.')) {
      deleteStudySet.mutate(studySetId);
    }
  };

  const handleFocusWeakConcepts = ({ studySetId, conceptKeys }: { studySetId?: string; conceptKeys: string[] }) => {
    if (studySetId && conceptKeys.length > 0) {
      setSelectedStudySet(studySetId);
      setConceptKeys(conceptKeys);
    }
  };

  const handlePracticeConcept = ({ studySetId, conceptKey }: { studySetId?: string; conceptKey: string }) => {
    if (studySetId) {
      setSelectedStudySet(studySetId);
      setConceptKeys([conceptKey]);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="flex justify-between items-center">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-10 w-32" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <Card key={i}>
              <CardHeader>
                <Skeleton className="h-6 w-3/4" />
                <Skeleton className="h-4 w-full" />
              </CardHeader>
              <CardContent>
                <Skeleton className="h-4 w-1/2 mb-2" />
                <Skeleton className="h-8 w-full" />
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold">Study Sets</h2>
          <p className="text-muted-foreground">
            AI-powered study materials generated from your notes
          </p>
        </div>
        <Button 
          onClick={() => setShowCreateDialog(true)}
          disabled={notes.length === 0}
        >
          <Plus className="w-4 h-4 mr-2" />
          Create Study Set
        </Button>
      </div>

      {/* Review Queue Alert */}
      {totalReviews > 0 && (
        <Card className="border-primary/50 bg-primary/5">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Clock className="w-5 h-5 text-primary" />
                <CardTitle className="text-lg">Ready for Review</CardTitle>
              </div>
              <Badge variant="secondary" className="text-sm">
                {totalReviews} cards
              </Badge>
            </div>
            <CardDescription>
              You have {totalReviews} cards ready for spaced repetition review
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-0">
            <Button variant="default" size="sm">
              <Target className="w-4 h-4 mr-2" />
              Start Review Session
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Global Concept Mastery Insights */}
      {studySets.length > 0 && (
        <ConceptMasteryPanel 
          showGlobalInsights 
          onFocusWeakConcepts={handleFocusWeakConcepts} 
          onPracticeConcept={handlePracticeConcept}
        />
      )}

      {/* No Notes Message */}
      {notes.length === 0 && (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <BookOpen className="w-12 h-12 text-muted-foreground mb-4" />
            <h3 className="text-lg font-semibold mb-2">No Notes Available</h3>
            <p className="text-muted-foreground text-center max-w-md">
              Create some project notes first to generate AI-powered study sets. 
              Your notes will be analyzed to create personalized flashcards, Q&A pairs, and more.
            </p>
          </CardContent>
        </Card>
      )}

      {/* Study Sets Grid */}
      {studySets.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {studySets.map((studySet) => (
            <Card key={studySet.id} className="hover:shadow-md transition-shadow">
              <CardHeader>
                <div className="flex justify-between items-start">
                  <div className="flex-1">
                    <CardTitle className="text-lg line-clamp-2">
                      {studySet.title}
                    </CardTitle>
                    {studySet.description && (
                      <CardDescription className="line-clamp-2 mt-1">
                        {studySet.description}
                      </CardDescription>
                    )}
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleDeleteStudySet(studySet.id)}
                    className="ml-2 text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                {/* Tags and Study Time */}
                <div className="flex flex-wrap gap-1 mb-4">
                  {/* Study Time Tag */}
                  <StudySetTimeTag studySetId={studySet.id} />
                  
                  {/* Concept Tags */}
                  {studySet.concept_tags.slice(0, 2).map((tag, index) => (
                    <Badge key={index} variant="secondary" className="text-xs">
                      {tag}
                    </Badge>
                  ))}
                  {studySet.concept_tags.length > 2 && (
                    <Badge variant="outline" className="text-xs">
                      +{studySet.concept_tags.length - 2} more
                    </Badge>
                  )}
                </div>

                {/* Set-specific Concept Mastery */}
                <div className="mb-4">
                  <ConceptMasteryPanel 
                    studySetId={studySet.id} 
                    onFocusWeakConcepts={handleFocusWeakConcepts}
                  />
                </div>

                {/* Study Button */}
                <Button 
                  className="w-full" 
                  variant="outline"
                  onClick={() => setSelectedStudySet(studySet.id)}
                >
                  <BookOpen className="w-4 h-4 mr-2" />
                  Study This Set
                </Button>

                <div className="flex justify-between items-center mt-3 text-sm text-muted-foreground">
                  <span>
                    Created {new Date(studySet.created_at).toLocaleDateString()}
                  </span>
                  <span>
                    {studySet.source_note_ids.length} note{studySet.source_note_ids.length !== 1 ? 's' : ''}
                  </span>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : notes.length > 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <Plus className="w-12 h-12 text-muted-foreground mb-4" />
            <h3 className="text-lg font-semibold mb-2">No Study Sets Yet</h3>
            <p className="text-muted-foreground text-center max-w-md mb-4">
              Generate your first AI-powered study set from your notes. 
              Our AI will create flashcards, Q&A pairs, and practice exercises.
            </p>
            <Button onClick={() => setShowCreateDialog(true)}>
              <Plus className="w-4 h-4 mr-2" />
              Create Your First Study Set
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {/* Dialogs */}
      <CreateStudySetDialog
        open={showCreateDialog}
        onOpenChange={setShowCreateDialog}
        notes={notes}
      />

      {selectedStudySet && (
        <StudySessionDialog
          open={!!selectedStudySet}
          onOpenChange={(open) => {
            if (!open) {
              setSelectedStudySet(null);
              setConceptKeys([]);
            }
          }}
          studySetId={selectedStudySet}
          conceptKeys={conceptKeys.length > 0 ? conceptKeys : undefined}
        />
      )}
    </div>
  );
};