import { useState, useEffect } from 'react';
import { ChevronDown, ChevronRight, Calendar, Palette, Plus, Trash2, Edit2, GripVertical, FileText } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useProjectNotes } from '@/hooks/useProjectNotes';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { useUpdateMilestoneColor, useUpdateMilestoneDates, useDeleteMilestone, useUpdateChecklistItemOrder } from '@/hooks/useProjectMutations';
import { MilestoneEditDialog } from './MilestoneEditDialog';
import { ChecklistItemCard } from './ChecklistItemCard';
import { minutesToHours, formatDateBadge } from '@/lib/utils';
import { Milestone } from '@/hooks/useProjectTree';
import { useTimer } from '@/hooks/useTimer';
import { useToast } from '@/hooks/use-toast';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors, DragEndEvent } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { sortItems, updateOrderIndices, resetToAutoOrder } from '@/lib/sortUtils';

type MilestoneCardProps = {
  milestone: Milestone;
  project: { 
    id: string; 
    start_date: string | null; 
    due_date: string | null; 
    color: string | null;
    workspace_id?: string | null;
  };
  onAddChecklistItem: () => void;
};

export function MilestoneCard({ milestone, project, onAddChecklistItem }: MilestoneCardProps) {
  const [isExpanded, setIsExpanded] = useState(true);
  const [colorValue, setColorValue] = useState(milestone.color || '#6b7280');
  const [startDate, setStartDate] = useState(milestone.start_date || '');
  const [dueDate, setDueDate] = useState(milestone.due_date || '');
  const [dateError, setDateError] = useState('');
  
  // Drag and drop for milestones
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: milestone.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };
  
  // Keep local state in sync with props
  useEffect(() => {
    setColorValue(milestone.color || '#6b7280');
    setStartDate(milestone.start_date || '');
    setDueDate(milestone.due_date || '');
  }, [milestone.color, milestone.start_date, milestone.due_date]);
  
  const updateColor = useUpdateMilestoneColor();
  const updateDates = useUpdateMilestoneDates();
  const deleteMilestone = useDeleteMilestone();
  const updateChecklistItemOrder = useUpdateChecklistItemOrder();
  const { startSession, endSession, activeSession } = useTimer();
  const { toast } = useToast();
  const navigate = useNavigate();
  const { hasNotesFor, getNotesCount, notes } = useProjectNotes();

  // Check if this milestone has notes (including milestone-level notes without tasks)
  // This remains functional regardless of milestone completion status
  const hasNotes = hasNotesFor({ milestoneId: milestone.id });
  const notesCount = getNotesCount({ milestoneId: milestone.id });
  
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    })
  );
  
  const sortedChecklistItems = sortItems(milestone.checklist);
  const hasManualChecklistOrder = sortedChecklistItems.some(item => (item.order_index ?? null) !== null && item.order_index !== 0);
  
  // Check if milestone is completed (all checklist items are done)
  const isCompleted = milestone.checklist.length > 0 && milestone.checklist.every(item => item.status === 'done');

  const handleResetChecklistOrder = () => {
    if (!sortedChecklistItems.length) return;
    
    const resetUpdates = resetToAutoOrder(sortedChecklistItems);
    updateChecklistItemOrder.mutate({ orderUpdates: resetUpdates });
  };
  
  const totalEstimated = milestone.checklist.reduce((sum, item) => sum + (item.est_minutes || 0), 0);
  const totalActual = milestone.checklist.reduce((sum, item) => sum + item.actual_minutes, 0);
  
  const handleChecklistDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    
    if (!over || !sortedChecklistItems) return;
    
    if (active.id !== over.id) {
      const { orderUpdates } = updateOrderIndices(
        sortedChecklistItems,
        active.id as string,
        over.id as string
      );
      
      updateChecklistItemOrder.mutate({ orderUpdates });
    }
  };

  const handleColorChange = (color: string) => {
    if (/^#[0-9A-F]{6}$/i.test(color)) {
      setColorValue(color);
      updateColor.mutate({ milestoneId: milestone.id, color });
    }
  };
  
  const validateAndUpdateDates = () => {
    setDateError('');
    
    const start = startDate || null;
    const due = dueDate || null;
    
    // Validate milestone dates are within project range
    if (start && project.start_date && start < project.start_date) {
      setDateError('Milestone start date must be after project start date');
      return;
    }
    if (due && project.due_date && due > project.due_date) {
      setDateError('Milestone due date must be before project due date');
      return;
    }
    if (start && due && start > due) {
      setDateError('Start date must be before due date');
      return;
    }
    
    updateDates.mutate({
      milestoneId: milestone.id,
      start_date: start,
      due_date: due,
      projectStartDate: project.start_date,
      projectDueDate: project.due_date
    });
  };
  
  const handleStartTimer = async (checklistItemId: string, updateStatus: (status: 'todo' | 'doing' | 'done') => void) => {
    try {
      await startSession(project.id, milestone.id, checklistItemId, 'work');
      // Automatically change status to "doing" when timer starts
      updateStatus('doing');
      
      toast({
        title: "Timer started! 🍅",
        description: "Focus session has begun.",
      });
    } catch (error) {
      toast({
        title: 'Failed to start timer',
        description: 'This item must belong to a project and milestone',
        variant: 'destructive'
      });
    }
  };
  
  const handleStopTimer = async () => {
    await endSession();
    
    toast({
      title: "Timer stopped",
      description: "Session ended successfully.",
    });
  };
  
  const isItemActiveTimer = (itemId: string) => {
    return activeSession?.checklist_item_id === itemId;
  };

  const handleViewNotes = () => {
    // If there's only one note, navigate directly to view it
    if (notesCount === 1) {
      const noteForMilestone = notes.find(note => note.milestone_id === milestone.id);
      if (noteForMilestone) {
        navigate(`/knowledge?tab=notes&viewNote=${noteForMilestone.id}`);
        return;
      }
    }
    // If multiple notes, navigate to Knowledge page with Project Notes tab and filter by this milestone
    navigate(`/knowledge?tab=notes&milestone=${milestone.id}`);
  };

  const progressPercent = totalEstimated > 0 ? Math.min((totalActual / totalEstimated) * 100, 100) : 0;

  return (
    <TooltipProvider>
      <Card 
        ref={setNodeRef}
        className={`ml-3 sm:ml-6 border-l-4 border-t border-r border-b motion-safe:animate-fade-in hover:shadow-sm transition-shadow ${isDragging ? 'opacity-50' : ''}`}
        style={{ 
          ...style,
          '--entity-color': milestone.color || '#6b7280',
          borderLeftColor: 'var(--entity-color)'
        } as React.CSSProperties}
      >
        <CardHeader className="pb-2 sm:pb-3 space-y-2 sm:space-y-3">
          {(milestone.start_date || milestone.due_date) && (
            <div className="flex gap-2">
              {milestone.start_date && (
                <Badge variant="secondary" className="text-xs px-2 py-1">
                  <span aria-label={`Start date: ${milestone.start_date}`}>
                    {formatDateBadge(milestone.start_date)}
                  </span>
                </Badge>
              )}
              {milestone.due_date && (
                <Badge variant="secondary" className="text-xs px-2 py-1">
                  <span aria-label={`Due date: ${milestone.due_date}`}>
                    Due {formatDateBadge(milestone.due_date)}
                  </span>
                </Badge>
              )}
            </div>
          )}
          <Collapsible open={isExpanded} onOpenChange={setIsExpanded}>
            <div className="space-y-3">
              {/* Mobile-First Milestone Header */}
              <CollapsibleTrigger asChild>
                <Button 
                  variant="ghost" 
                  className="p-2 h-auto w-full justify-start hover:bg-muted/30 rounded-md focus-visible:ring-2"
                  style={{ '--tw-ring-color': 'var(--entity-color)' } as React.CSSProperties}
                  aria-label={`${isExpanded ? 'Collapse' : 'Expand'} milestone ${milestone.title}`}
                >
                  <div className="flex items-center gap-3 w-full">
                    <div
                      {...attributes}
                      {...listeners}
                      className="cursor-grab active:cursor-grabbing p-1"
                    >
                      <GripVertical className="h-3 w-3 text-muted-foreground" />
                    </div>
                    {isExpanded ? <ChevronDown className="h-4 w-4 text-muted-foreground flex-shrink-0" /> : <ChevronRight className="h-4 w-4 text-muted-foreground flex-shrink-0" />}
                    <div 
                      className="w-3 h-3 rounded-full motion-safe:hover:scale-110 transition-transform flex-shrink-0" 
                      style={{ backgroundColor: 'var(--entity-color)' }}
                    />
                    <h3 className="font-semibold text-foreground text-left flex-1 min-w-0 truncate">{milestone.title}</h3>
                  </div>
                </Button>
              </CollapsibleTrigger>
              
              {/* Metrics and Actions - Stack on mobile */}
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 ml-5 sm:ml-7">
                <div className="flex flex-col xs:flex-row xs:items-center gap-1 xs:gap-2">
                  <div className="text-sm text-muted-foreground font-medium">
                    Est: {minutesToHours(totalEstimated)}h | Actual: {minutesToHours(totalActual)}h
                  </div>
                  {totalEstimated > 0 && (
                    <div className="flex items-center gap-2">
                      <Progress 
                        value={progressPercent} 
                        className="h-1.5 w-16 sm:w-20"
                        style={{ 
                          '--tw-bg-opacity': '0.6',
                          '--progress-foreground': 'var(--entity-color)'
                        } as React.CSSProperties}
                      />
                      <span className="text-xs text-muted-foreground w-8 text-right">
                        {Math.round(progressPercent)}%
                      </span>
                    </div>
                  )}
                </div>
                
                {/* Compact Action Toolbar */}
                <div className="flex items-center gap-0.5 bg-muted/20 rounded-md p-0.5 w-fit overflow-x-auto">
                  {hasNotes && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button 
                          variant="ghost" 
                          size="sm"
                          className="h-7 w-7 p-0 opacity-80 hover:opacity-100 flex-shrink-0 relative !pointer-events-auto cursor-pointer"
                          onClick={handleViewNotes}
                          disabled={false} // Explicitly enable the button regardless of completion
                          style={{ 
                            color: 'var(--entity-color)',
                            pointerEvents: 'auto' // Force clickability
                          }}
                          aria-label={`View ${notesCount} note${notesCount !== 1 ? 's' : ''} for this milestone`}
                        >
                          <FileText className="h-3.5 w-3.5" />
                          {notesCount > 1 && (
                            <Badge 
                              variant="secondary" 
                              className="absolute -top-1 -right-1 h-4 w-4 p-0 text-xs flex items-center justify-center"
                            >
                              {notesCount}
                            </Badge>
                          )}
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>
                        <p>View {notesCount} note{notesCount !== 1 ? 's' : ''}</p>
                      </TooltipContent>
                    </Tooltip>
                  )}
                  <Tooltip>
                    <MilestoneEditDialog milestone={milestone}>
                      <TooltipTrigger asChild>
                        <Button 
                          variant="ghost" 
                          size="sm"
                          className="h-7 w-7 p-0 opacity-80 hover:opacity-100 flex-shrink-0"
                          style={{ color: 'var(--entity-color)' }}
                          aria-label="Edit milestone"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </Button>
                      </TooltipTrigger>
                    </MilestoneEditDialog>
                    <TooltipContent>
                      <p>Edit milestone</p>
                    </TooltipContent>
                  </Tooltip>
                  
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    onClick={onAddChecklistItem}
                    className="h-7 w-7 p-0 opacity-90 hover:opacity-100 flex-shrink-0"
                    style={{ color: 'var(--entity-color)' }}
                    aria-label="Add checklist item"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </Button>
                  
                  {hasManualChecklistOrder && (
                    <Button 
                      variant="ghost" 
                      size="sm" 
                      onClick={handleResetChecklistOrder}
                      className="h-7 px-2 text-xs opacity-80 hover:opacity-100 flex-shrink-0"
                      style={{ color: 'var(--entity-color)' }}
                      aria-label="Reset checklist order"
                    >
                      Reset
                    </Button>
                  )}
                  
                  <Popover>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <PopoverTrigger asChild>
                          <Button 
                            variant="ghost" 
                            size="sm"
                            className="h-7 w-7 p-0 opacity-80 hover:opacity-100 flex-shrink-0"
                            style={{ color: 'var(--entity-color)' }}
                            aria-label="Change milestone color"
                          >
                            <Palette className="h-3.5 w-3.5" />
                          </Button>
                        </PopoverTrigger>
                      </TooltipTrigger>
                      <TooltipContent>
                        <p>Change color</p>
                      </TooltipContent>
                    </Tooltip>
                    <PopoverContent className="w-64 bg-popover border shadow-lg z-50">
                      <div className="space-y-3">
                        <div>
                          <label className="text-sm font-medium">Milestone Color</label>
                          <Input
                            type="color"
                            value={colorValue}
                            onChange={(e) => handleColorChange(e.target.value)}
                            className="w-full h-10 mt-1"
                          />
                        </div>
                      </div>
                    </PopoverContent>
                  </Popover>
                  
                  <Popover>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <PopoverTrigger asChild>
                          <Button 
                            variant="ghost" 
                            size="sm"
                            className="h-7 w-7 p-0 opacity-80 hover:opacity-100 flex-shrink-0"
                            style={{ color: 'var(--entity-color)' }}
                            aria-label="Set milestone dates"
                          >
                            <Calendar className="h-3.5 w-3.5" />
                          </Button>
                        </PopoverTrigger>
                      </TooltipTrigger>
                      <TooltipContent>
                        <p>Set dates</p>
                      </TooltipContent>
                    </Tooltip>
                    <PopoverContent className="w-80 bg-popover border shadow-lg z-50">
                      <div className="space-y-3">
                        <div>
                          <label className="text-sm font-medium">Start Date</label>
                          <Input
                            type="date"
                            value={startDate}
                            onChange={(e) => setStartDate(e.target.value)}
                            onBlur={validateAndUpdateDates}
                            className="mt-1"
                          />
                        </div>
                        <div>
                          <label className="text-sm font-medium">Due Date</label>
                          <Input
                            type="date"
                            value={dueDate}
                            onChange={(e) => setDueDate(e.target.value)}
                            onBlur={validateAndUpdateDates}
                            className="mt-1"
                          />
                        </div>
                        {dateError && (
                          <p className="text-sm text-destructive">{dateError}</p>
                        )}
                      </div>
                    </PopoverContent>
                  </Popover>
                  
                  <AlertDialog>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <AlertDialogTrigger asChild>
                          <Button 
                            variant="ghost" 
                            size="sm"
                            className="h-7 w-7 p-0 opacity-60 hover:opacity-100 text-destructive hover:text-destructive flex-shrink-0"
                            aria-label="Delete milestone"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </AlertDialogTrigger>
                      </TooltipTrigger>
                      <TooltipContent>
                        <p>Delete milestone</p>
                      </TooltipContent>
                    </Tooltip>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Delete Milestone</AlertDialogTitle>
                        <AlertDialogDescription>
                          Are you sure you want to delete "{milestone.title}"? This will also delete all checklist items within this milestone. This action cannot be undone.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction 
                          onClick={() => deleteMilestone.mutate({ milestoneId: milestone.id })}
                          className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                        >
                          Delete Milestone
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              </div>
            </div>
          
            <CollapsibleContent className="motion-safe:animate-accordion-down">
              <CardContent className="pt-3 px-0">
                <div className="space-y-2">
                  <DndContext
                    sensors={sensors}
                    collisionDetection={closestCenter}
                    onDragEnd={handleChecklistDragEnd}
                  >
                    <SortableContext items={sortedChecklistItems.map(item => item.id)} strategy={verticalListSortingStrategy}>
                      {sortedChecklistItems.map((item) => (
                        <ChecklistItemCard
                          key={item.id}
                          item={item}
                          projectId={project.id}
                          milestoneId={milestone.id}
                          milestoneColor={milestone.color}
                          workspaceId={project.workspace_id}
                          onStartTimer={(updateStatus) => handleStartTimer(item.id, updateStatus)}
                          onStopTimer={handleStopTimer}
                          isActiveTimer={isItemActiveTimer(item.id)}
                        />
                      ))}
                    </SortableContext>
                  </DndContext>
                  
                  {milestone.checklist.length === 0 && (
                    <div className="text-center py-8 mx-5 sm:mx-8">
                      <div className="w-8 h-8 mx-auto rounded-full bg-muted/20 flex items-center justify-center mb-2">
                        <Plus className="h-4 w-4 text-muted-foreground/50" />
                      </div>
                      <p className="text-sm text-muted-foreground">
                        No checklist items yet
                      </p>
                    </div>
                  )}
                </div>
              </CardContent>
            </CollapsibleContent>
          </Collapsible>
        </CardHeader>
      </Card>
    </TooltipProvider>
  );
}