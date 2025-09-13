import { useState, useEffect } from 'react';
import { Check, TrendingUp, TrendingDown, Clock, Calendar, Target, Filter } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { type EstimateAdjustment, useEstimateAdjustments } from '@/hooks/useEstimateAdjustments';
import { type TaskRowWithPerformance } from '@/hooks/useTasksWithPerformance';

interface EstimateAdjustmentsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tasks: TaskRowWithPerformance[];
  onSuccess: () => void;
}

export function EstimateAdjustmentsDialog({
  open,
  onOpenChange,
  tasks,
  onSuccess
}: EstimateAdjustmentsDialogProps) {
  const { generateSuggestions, applyAdjustments, loading } = useEstimateAdjustments();
  const [selectedAdjustments, setSelectedAdjustments] = useState<Record<string, number>>({});
  const [selectedProjectIds, setSelectedProjectIds] = useState<string[]>([]);
  const [showProjectFilter, setShowProjectFilter] = useState(false);
  const [hasInitializedProjects, setHasInitializedProjects] = useState(false);

  // Extract unique projects from tasks
  const availableProjects = Array.from(
    new Map(
      tasks
        .filter(task => task.project_id && task.project_title)
        .map(task => [task.project_id, { 
          id: task.project_id!, 
          title: task.project_title!, 
          color: task.project_color 
        }])
    ).values()
  ).sort((a, b) => a.title.localeCompare(b.title));

  // Debug logging
  console.log('EstimateAdjustmentsDialog Debug:', {
    totalTasks: tasks.length,
    tasksWithProjects: tasks.filter(task => task.project_id && task.project_title).length,
    availableProjects: availableProjects,
    availableProjectsCount: availableProjects.length,
    selectedProjectIds,
    showProjectFilter
  });

  // Initialize selected projects to all projects when dialog opens
  useEffect(() => {
    if (open && availableProjects.length > 0 && !hasInitializedProjects) {
      setSelectedProjectIds(availableProjects.map(p => p.id));
      setHasInitializedProjects(true);
    } else if (!open) {
      setHasInitializedProjects(false);
    }
  }, [open, availableProjects.length, hasInitializedProjects]);

  const suggestions = generateSuggestions(tasks, selectedProjectIds.length === availableProjects.length ? undefined : selectedProjectIds);
  const completedTaskSuggestions = suggestions.filter(s => !s.is_future_task);
  const futureTaskSuggestions = suggestions.filter(s => s.is_future_task);

  const toggleProjectSelection = (projectId: string, selected: boolean) => {
    setSelectedProjectIds(prev => {
      if (selected) {
        return [...prev, projectId];
      } else {
        return prev.filter(id => id !== projectId);
      }
    });
    // Clear adjustments when project filter changes
    setSelectedAdjustments({});
  };

  const toggleAllProjects = (selectAll: boolean) => {
    if (selectAll) {
      setSelectedProjectIds(availableProjects.map(p => p.id));
    } else {
      setSelectedProjectIds([]);
    }
    // Clear adjustments when project filter changes
    setSelectedAdjustments({});
  };

  const toggleAdjustment = (suggestion: EstimateAdjustment, selected: boolean) => {
    setSelectedAdjustments(prev => {
      const updated = { ...prev };
      if (selected) {
        updated[suggestion.checklist_id] = suggestion.proposed_est;
      } else {
        delete updated[suggestion.checklist_id];
      }
      return updated;
    });
  };

  const toggleSelectAll = (selectAll: boolean) => {
    if (selectAll) {
      const allAdjustments: Record<string, number> = {};
      suggestions.forEach(suggestion => {
        allAdjustments[suggestion.checklist_id] = suggestion.proposed_est;
      });
      setSelectedAdjustments(allAdjustments);
    } else {
      setSelectedAdjustments({});
    }
  };

  const handleApply = async () => {
    try {
      await applyAdjustments(selectedAdjustments);
      setSelectedAdjustments({});
      onSuccess();
      onOpenChange(false);
    } catch (error) {
      // Error handling is done in the hook
    }
  };

  const formatMinutes = (minutes: number) => {
    if (minutes >= 60) {
      const hours = Math.floor(minutes / 60);
      const remainingMinutes = minutes % 60;
      return remainingMinutes > 0 ? `${hours}h ${remainingMinutes}m` : `${hours}h`;
    }
    return `${minutes}m`;
  };

  const selectedCount = Object.keys(selectedAdjustments).length;
  const allSelected = selectedCount === suggestions.length;
  const someSelected = selectedCount > 0 && selectedCount < suggestions.length;
  
  const allProjectsSelected = selectedProjectIds.length === availableProjects.length;
  const someProjectsSelected = selectedProjectIds.length > 0 && selectedProjectIds.length < availableProjects.length;

  if (suggestions.length === 0) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>No Estimate Adjustments Needed</DialogTitle>
            <DialogDescription>
              All your task estimates appear to be accurate based on your actual work time. 
              Keep logging focus sessions to get better suggestions!
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Close
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <TrendingUp className="h-5 w-5" />
            Adaptive Task Estimates
          </DialogTitle>
          <DialogDescription>
            AI has analyzed your work patterns and milestone completion data to suggest estimate adjustments.
            {futureTaskSuggestions.length > 0 && (
              <> Includes suggestions for future tasks based on your historical performance patterns.</>
            )}
            Milestone totals will update automatically when you apply changes.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Project Filter Section */}
          {availableProjects.length >= 1 && (
            <Collapsible open={showProjectFilter} onOpenChange={setShowProjectFilter}>
              <CollapsibleTrigger asChild>
                <div className="flex items-center gap-3 p-3 bg-muted/30 rounded-lg cursor-pointer hover:bg-muted/50 transition-colors">
                  <Filter className="h-4 w-4" />
                  <span className="text-sm font-medium">
                    Filter by Projects ({selectedProjectIds.length}/{availableProjects.length}) 
                    {availableProjects.length === 1 ? ' - Debug Mode' : ''}
                  </span>
                  <div className="flex-1" />
                  {selectedProjectIds.length < availableProjects.length && (
                    <Badge variant="outline" className="text-xs">
                      Filtered
                    </Badge>
                  )}
                </div>
              </CollapsibleTrigger>
              <CollapsibleContent className="mt-2">
                <div className="p-3 border rounded-lg bg-background space-y-3">
                  <div className="flex items-center gap-3">
                    <Checkbox
                      id="select-all-projects"
                      checked={allProjectsSelected}
                      onCheckedChange={toggleAllProjects}
                      ref={(el) => {
                        if (el && el.querySelector('input')) {
                          (el.querySelector('input') as HTMLInputElement).indeterminate = someProjectsSelected;
                        }
                      }}
                    />
                    <label htmlFor="select-all-projects" className="text-sm font-medium cursor-pointer">
                      {allProjectsSelected ? 'Deselect All Projects' : someProjectsSelected ? 'Select All Projects' : 'Select All Projects'}
                    </label>
                  </div>
                  <Separator />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {availableProjects.map((project) => (
                      <div key={project.id} className="flex items-center gap-2">
                        <Checkbox
                          id={`project-${project.id}`}
                          checked={selectedProjectIds.includes(project.id)}
                          onCheckedChange={(checked) => toggleProjectSelection(project.id, checked as boolean)}
                        />
                        <label 
                          htmlFor={`project-${project.id}`} 
                          className="text-sm cursor-pointer flex items-center gap-2 flex-1"
                        >
                          {project.color && (
                            <div
                              className="w-3 h-3 rounded-full flex-shrink-0"
                              style={{ backgroundColor: project.color }}
                            />
                          )}
                          <span className="truncate">{project.title}</span>
                        </label>
                      </div>
                    ))}
                  </div>
                </div>
              </CollapsibleContent>
            </Collapsible>
          )}

          {/* Select All Controls */}
          <div className="flex items-center gap-3 p-3 bg-muted/50 rounded-lg">
              <Checkbox
                id="select-all"
                checked={allSelected}
                onCheckedChange={toggleSelectAll}
                ref={(el) => {
                  if (el && el.querySelector('input')) {
                    (el.querySelector('input') as HTMLInputElement).indeterminate = someSelected;
                  }
                }}
              />
            <label htmlFor="select-all" className="text-sm font-medium cursor-pointer">
              {allSelected ? 'Deselect All' : someSelected ? 'Select All' : 'Select All'}
            </label>
            <div className="flex-1" />
            <Badge variant="outline">
              {suggestions.length} suggestion{suggestions.length !== 1 ? 's' : ''}
              {selectedProjectIds.length < availableProjects.length && availableProjects.length > 1 && (
                <span className="text-muted-foreground">
                  • {selectedProjectIds.length}/{availableProjects.length} projects
                </span>
              )}
            </Badge>
          </div>

          {/* Suggestions List */}
          <div className="space-y-6">
            {/* Completed Tasks Section */}
            {completedTaskSuggestions.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                  <Check className="h-4 w-4" />
                  Completed Tasks ({completedTaskSuggestions.length})
                </div>
                {completedTaskSuggestions.map((suggestion, index) => (
                  <SuggestionCard 
                    key={suggestion.checklist_id}
                    suggestion={suggestion}
                    isSelected={suggestion.checklist_id in selectedAdjustments}
                    onToggle={toggleAdjustment}
                    formatMinutes={formatMinutes}
                    showSeparator={index < completedTaskSuggestions.length - 1}
                  />
                ))}
              </div>
            )}

            {/* Future Tasks Section */}
            {futureTaskSuggestions.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                  <Target className="h-4 w-4" />
                  Future Tasks ({futureTaskSuggestions.length})
                  <Badge variant="outline" className="text-xs">
                    Pattern-based suggestions
                  </Badge>
                </div>
                {futureTaskSuggestions.map((suggestion, index) => (
                  <SuggestionCard 
                    key={suggestion.checklist_id}
                    suggestion={suggestion}
                    isSelected={suggestion.checklist_id in selectedAdjustments}
                    onToggle={toggleAdjustment}
                    formatMinutes={formatMinutes}
                    showSeparator={index < futureTaskSuggestions.length - 1}
                  />
                ))}
              </div>
            )}

            {/* Legacy: Single section if no separation needed */}
            {completedTaskSuggestions.length === 0 && futureTaskSuggestions.length === 0 && (
              <div className="space-y-3">
                {suggestions.map((suggestion, index) => (
                  <SuggestionCard 
                    key={suggestion.checklist_id}
                    suggestion={suggestion}
                    isSelected={suggestion.checklist_id in selectedAdjustments}
                    onToggle={toggleAdjustment}
                    formatMinutes={formatMinutes}
                    showSeparator={index < suggestions.length - 1}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Actions */}
          <div className="flex items-center justify-between pt-4 border-t">
            <div className="text-sm text-muted-foreground">
              {selectedCount > 0 ? (
                `${selectedCount} adjustment${selectedCount !== 1 ? 's' : ''} selected`
              ) : (
                'Select adjustments to apply'
              )}
            </div>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>
                Cancel
              </Button>
              <Button 
                onClick={handleApply} 
                disabled={selectedCount === 0 || loading}
                className="shadow-primary"
              >
                {loading ? (
                  <>
                    <Check className="h-4 w-4 mr-2 animate-spin" />
                    Applying...
                  </>
                ) : (
                  <>
                    <Check className="h-4 w-4 mr-2" />
                    Apply Selected ({selectedCount})
                  </>
                )}
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

interface SuggestionCardProps {
  suggestion: EstimateAdjustment;
  isSelected: boolean;
  onToggle: (suggestion: EstimateAdjustment, selected: boolean) => void;
  formatMinutes: (minutes: number) => string;
  showSeparator: boolean;
}

function SuggestionCard({ 
  suggestion, 
  isSelected, 
  onToggle, 
  formatMinutes, 
  showSeparator 
}: SuggestionCardProps) {
  const isIncrease = suggestion.delta > 0;
  const isFutureTask = suggestion.is_future_task;

  return (
    <div>
      <div className={`p-4 rounded-lg border transition-colors ${
        isSelected ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted/50'
      } ${isFutureTask ? 'border-l-4 border-l-orange-500' : ''}`}>
        <div className="flex items-start gap-3">
          <Checkbox
            id={`adjustment-${suggestion.checklist_id}`}
            checked={isSelected}
            onCheckedChange={(checked) => onToggle(suggestion, checked as boolean)}
          />
          
          <div className="flex-1 space-y-2">
            <div className="flex items-start justify-between">
              <div className="space-y-1">
                <h4 className="font-medium text-sm">{suggestion.task_title}</h4>
                {suggestion.milestone_title && (
                  <div className="flex items-center gap-1 text-xs text-muted-foreground">
                    <Calendar className="h-3 w-3" />
                    {suggestion.milestone_title}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-2">
                {isFutureTask && (
                  <Badge variant="outline" className="text-xs">
                    Future
                  </Badge>
                )}
                {isIncrease ? (
                  <TrendingUp className="h-4 w-4 text-destructive" />
                ) : (
                  <TrendingDown className="h-4 w-4 text-success" />
                )}
                <Badge variant={isIncrease ? "destructive" : "default"}>
                  {isIncrease ? '+' : ''}{formatMinutes(suggestion.delta)}
                </Badge>
              </div>
            </div>

            <div className="flex items-center justify-between text-sm text-muted-foreground">
              <span>{suggestion.rationale}</span>
              <div className="flex items-center gap-2">
                <Clock className="h-3 w-3" />
                <span>
                  {formatMinutes(suggestion.current_est)} → {formatMinutes(suggestion.proposed_est)}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
      {showSeparator && <Separator className="my-2" />}
    </div>
  );
}