import React, { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Loader2, FileText, Tags } from 'lucide-react';
import { useStudySets } from '@/hooks/useStudySets';

interface CreateStudySetDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  notes: Array<{
    id: string;
    title: string;
    content?: string;
    tags?: string[];
    created_at: string;
  }>;
}

export const CreateStudySetDialog: React.FC<CreateStudySetDialogProps> = ({
  open,
  onOpenChange,
  notes,
}) => {
  const [selectedNotes, setSelectedNotes] = useState<string[]>([]);
  const [customPrompt, setCustomPrompt] = useState('');
  const { generateStudySet, isGenerating } = useStudySets();

  const handleNoteToggle = (noteId: string) => {
    setSelectedNotes(prev => 
      prev.includes(noteId)
        ? prev.filter(id => id !== noteId)
        : [...prev, noteId]
    );
  };

  const handleSelectAll = () => {
    setSelectedNotes(notes.map(note => note.id));
  };

  const handleSelectNone = () => {
    setSelectedNotes([]);
  };

  const handleGenerate = async () => {
    if (selectedNotes.length === 0) return;

    try {
      await generateStudySet.mutateAsync({
        noteIds: selectedNotes,
        customPrompt: customPrompt.trim() || undefined,
      });
      
      // Reset form and close dialog
      setSelectedNotes([]);
      setCustomPrompt('');
      onOpenChange(false);
    } catch (error) {
      // Error is handled by the hook
      console.error('Failed to generate study set:', error);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Generate Study Set</DialogTitle>
          <DialogDescription>
            Select notes to include in your AI-generated study set. The AI will analyze 
            your content and create flashcards, Q&A pairs, and practice exercises.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          {/* Note Selection */}
          <div className="space-y-3">
            <div className="flex justify-between items-center">
              <Label className="text-base font-medium">
                Select Notes ({selectedNotes.length} of {notes.length})
              </Label>
              <div className="space-x-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleSelectAll}
                  disabled={selectedNotes.length === notes.length}
                >
                  Select All
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleSelectNone}
                  disabled={selectedNotes.length === 0}
                >
                  Select None
                </Button>
              </div>
            </div>

            <div className="grid gap-2 max-h-64 overflow-y-auto">
              {notes.map((note) => (
                <Card 
                  key={note.id} 
                  className={`cursor-pointer transition-colors ${
                    selectedNotes.includes(note.id) 
                      ? 'ring-2 ring-primary bg-primary/5' 
                      : 'hover:bg-muted/50'
                  }`}
                  onClick={() => handleNoteToggle(note.id)}
                >
                  <CardContent className="p-3">
                    <div className="flex items-start space-x-3">
                      <Checkbox
                        checked={selectedNotes.includes(note.id)}
                        onChange={() => handleNoteToggle(note.id)}
                        className="mt-0.5"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center space-x-2 mb-1">
                          <FileText className="w-4 h-4 text-muted-foreground" />
                          <p className="font-medium truncate">{note.title}</p>
                        </div>
                        
                        {note.content && (
                          <p className="text-sm text-muted-foreground line-clamp-2">
                            {note.content}
                          </p>
                        )}
                        
                        <div className="flex items-center justify-between mt-2">
                          {note.tags && note.tags.length > 0 && (
                            <div className="flex items-center space-x-1">
                              <Tags className="w-3 h-3 text-muted-foreground" />
                              <div className="flex flex-wrap gap-1">
                                {note.tags.slice(0, 2).map((tag, index) => (
                                  <Badge key={index} variant="outline" className="text-xs">
                                    {tag}
                                  </Badge>
                                ))}
                                {note.tags.length > 2 && (
                                  <Badge variant="outline" className="text-xs">
                                    +{note.tags.length - 2}
                                  </Badge>
                                )}
                              </div>
                            </div>
                          )}
                          
                          <span className="text-xs text-muted-foreground">
                            {new Date(note.created_at).toLocaleDateString()}
                          </span>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>

          {/* Custom Instructions */}
          <div className="space-y-2">
            <Label htmlFor="custom-prompt">
              Custom Instructions (Optional)
            </Label>
            <Textarea
              id="custom-prompt"
              placeholder="Add specific instructions for the AI, such as difficulty level, focus areas, or study format preferences..."
              value={customPrompt}
              onChange={(e) => setCustomPrompt(e.target.value)}
              rows={3}
            />
            <p className="text-xs text-muted-foreground">
              Example: "Focus on key definitions and create more challenging questions" 
              or "Include step-by-step process questions"
            </p>
          </div>
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isGenerating}
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={handleGenerate}
            disabled={selectedNotes.length === 0 || isGenerating}
          >
            {isGenerating ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Generating...
              </>
            ) : (
              'Generate Study Set'
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};