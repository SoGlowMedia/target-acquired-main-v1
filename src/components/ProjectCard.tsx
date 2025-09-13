import { useState, useEffect } from 'react';
import { ChevronDown, ChevronRight, Calendar, Palette, Plus, Trash2, Edit2, GripVertical, Bot, Share2, User } from 'lucide-react';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { useUpdateProjectColor, useUpdateProjectDates, useDeleteProject, useUpdateMilestoneOrder } from '@/hooks/useProjectMutations';
import { useMakeProjectPersonal } from '@/hooks/useShareProject';
import { ShareProjectDialog } from './ShareProjectDialog';
import { ProjectEditDialog } from './ProjectEditDialog';
import { MilestoneCard } from './MilestoneCard';
import { minutesToHours, formatDateBadge } from '@/lib/utils';
import { Project } from '@/hooks/useProjectTree';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors, DragEndEvent } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { sortItems, updateOrderIndices, resetToAutoOrder } from '@/lib/sortUtils';

type ProjectCardProps = {
  project: Project;
  onAddMilestone: () => void;
  onAddChecklistItem: (milestoneId: string, milestoneName: string) => void;
  onPlanWithAI?: () => void;
};

export function ProjectCard({ project, onAddMilestone, onAddChecklistItem, onPlanWithAI }: ProjectCardProps) {
  const [isExpanded, setIsExpanded] = useState(true);
  const [colorValue, setColorValue] = useState(project.color || '#6b7280');
  const [startDate, setStartDate] = useState(project.start_date || '');
  const [dueDate, setDueDate] = useState(project.due_date || '');
  const [dateError, setDateError] = useState('');
  
  // Drag and drop for projects
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: project.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  // Keep local state in sync with props
  useEffect(() => {
    setColorValue(project.color || '#6b7280');
    setStartDate(project.start_date || '');
    setDueDate(project.due_date || '');
  }, [project.color, project.start_date, project.due_date]);
  
  const updateColor = useUpdateProjectColor();
  const updateDates = useUpdateProjectDates();
  const deleteProject = useDeleteProject();
  const updateMilestoneOrder = useUpdateMilestoneOrder();
  const makePersonal = useMakeProjectPersonal();
  
  const isPersonalProject = !project.workspace_id;
  
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    })
  );
  
  const sortedMilestones = sortItems(project.milestones);
  const hasManualMilestoneOrder = sortedMilestones.some(m => (m.order_index ?? null) !== null && m.order_index !== 0);

  const handleResetMilestoneOrder = () => {
    if (!sortedMilestones.length) return;
    
    const resetUpdates = resetToAutoOrder(sortedMilestones);
    updateMilestoneOrder.mutate({ orderUpdates: resetUpdates });
  };
  
  const totalEstimated = project.milestones.reduce(
    (sum, milestone) => sum + milestone.checklist.reduce(
      (mSum, item) => mSum + (item.est_minutes || 0), 0
    ), 0
  );
  
  const totalActual = project.milestones.reduce(
    (sum, milestone) => sum + milestone.checklist.reduce(
      (mSum, item) => mSum + item.actual_minutes, 0
    ), 0
  );
  
  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    
    if (!over || !sortedMilestones) return;
    
    if (active.id !== over.id) {
      const { orderUpdates } = updateOrderIndices(
        sortedMilestones,
        active.id as string,
        over.id as string
      );
      
      updateMilestoneOrder.mutate({ orderUpdates });
    }
  };

  const handleColorChange = (color: string) => {
    if (/^#[0-9A-F]{6}$/i.test(color)) {
      setColorValue(color);
      updateColor.mutate({ projectId: project.id, color });
    }
  };
  
  const validateAndUpdateDates = () => {
    setDateError('');
    
    const start = startDate || null;
    const due = dueDate || null;
    
    if (start && due && start > due) {
      setDateError('Start date must be before due date');
      return;
    }
    
    updateDates.mutate({
      projectId: project.id,
      start_date: start,
      due_date: due
    });
  };

  const progressPercent = totalEstimated > 0 ? Math.min((totalActual / totalEstimated) * 100, 100) : 0;

  return (
    <TooltipProvider>
      <Card 
        ref={setNodeRef}
        className={`mb-4 sm:mb-6 border-2 motion-safe:animate-fade-in hover:shadow-md transition-shadow ${isDragging ? 'opacity-50' : ''}`}
        style={{ 
          ...style,
          '--entity-color': project.color || '#6b7280',
          borderColor: 'var(--entity-color)'
        } as React.CSSProperties}
      >
        <CardHeader className="pb-3 sm:pb-4 space-y-3 sm:space-y-4">
          {(project.start_date || project.due_date) && (
            <div className="flex gap-2">
              {project.start_date && (
                <Badge variant="outline" className="text-xs px-2 py-1">
                  <span aria-label={`Start date: ${project.start_date}`}>
                    {formatDateBadge(project.start_date)}
                  </span>
                </Badge>
              )}
              {project.due_date && (
                <Badge variant="outline" className="text-xs px-2 py-1">
                  <span aria-label={`Due date: ${project.due_date}`}>
                    Due {formatDateBadge(project.due_date)}
                  </span>
                </Badge>
              )}
            </div>
          )}
          <Collapsible open={isExpanded} onOpenChange={setIsExpanded}>
            <div className="space-y-4">
              {/* Mobile-First Header Layout */}
              <CollapsibleTrigger asChild>
                <Button 
                  variant="ghost" 
                  className="p-2 h-auto w-full justify-start hover:bg-muted/50 rounded-lg focus-visible:ring-2"
                  style={{ '--tw-ring-color': 'var(--entity-color)' } as React.CSSProperties}
                  aria-label={`${isExpanded ? 'Collapse' : 'Expand'} project ${project.title}`}
                >
                  <div className="flex items-center gap-3 w-full">
                    <div
                      {...attributes}
                      {...listeners}
                      className="cursor-grab active:cursor-grabbing p-1"
                    >
                      <GripVertical className="h-4 w-4 text-muted-foreground" />
                    </div>
                    {isExpanded ? <ChevronDown className="h-5 w-5 text-muted-foreground flex-shrink-0" /> : <ChevronRight className="h-5 w-5 text-muted-foreground flex-shrink-0" />}
                    <div 
                      className="w-5 h-5 md:w-6 md:h-6 rounded-full border-2 motion-safe:hover:scale-110 transition-transform flex-shrink-0" 
                      style={{ backgroundColor: 'var(--entity-color)' }}
                    />
                    <h2 className="text-lg md:text-2xl font-bold text-foreground text-left flex-1 min-w-0 truncate">{project.title}</h2>
                  </div>
                </Button>
              </CollapsibleTrigger>
              
              {/* Metrics Section - Stack on mobile */}
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="flex flex-col xs:flex-row xs:items-center gap-2 xs:gap-4">
                  <div className="text-sm text-muted-foreground font-medium">
                    Est: {minutesToHours(totalEstimated)}h | Actual: {minutesToHours(totalActual)}h
                  </div>
                  {totalEstimated > 0 && (
                    <div className="flex items-center gap-2">
                      <Progress 
                        value={progressPercent} 
                        className="h-2 w-20 sm:w-24"
                        style={{ '--tw-bg-opacity': '0.6' } as React.CSSProperties}
                      />
                      <span className="text-xs text-muted-foreground w-8 text-right">
                        {Math.round(progressPercent)}%
                      </span>
                    </div>
                  )}
                </div>
                
                {/* Action Toolbar - Responsive */}
                <div className="flex items-center gap-1 bg-muted/30 rounded-lg p-1 overflow-x-auto">
                  <Tooltip>
                    <ProjectEditDialog project={project}>
                      <TooltipTrigger asChild>
                        <Button 
                          variant="ghost" 
                          size="sm"
                          className="h-8 px-2 sm:px-3 hover:bg-background whitespace-nowrap"
                          style={{ 
                            color: 'var(--entity-color)',
                            borderColor: 'var(--entity-color)'
                          }}
                          aria-label="Edit project"
                        >
                          <Edit2 className="h-4 w-4" />
                          <span className="ml-1 hidden xs:inline">Edit</span>
                        </Button>
                      </TooltipTrigger>
                    </ProjectEditDialog>
                    <TooltipContent>
                      <p>Edit project details</p>
                    </TooltipContent>
                  </Tooltip>
                  
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    onClick={onAddMilestone}
                    className="h-8 px-2 sm:px-3 hover:bg-background whitespace-nowrap"
                    style={{ 
                      color: 'var(--entity-color)',
                      borderColor: 'var(--entity-color)',
                      '--tw-ring-color': 'var(--entity-color)'
                    } as React.CSSProperties}
                    aria-label="Add milestone"
                  >
                    <Plus className="h-4 w-4" />
                    <span className="ml-1 hidden xs:inline">Add</span>
                  </Button>

                    {onPlanWithAI && (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button 
                            variant="ghost" 
                            size="sm" 
                            onClick={onPlanWithAI}
                            className="h-8 px-2 sm:px-3 hover:bg-background whitespace-nowrap"
                            style={{ 
                              color: 'var(--entity-color)',
                              borderColor: 'var(--entity-color)',
                              '--tw-ring-color': 'var(--entity-color)'
                            } as React.CSSProperties}
                            aria-label="Plan with AI"
                          >
                            <Bot className="h-4 w-4" />
                            <span className="ml-1 hidden xs:inline">AI</span>
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>
                          <p>Plan with AI</p>
                        </TooltipContent>
                      </Tooltip>
                    )}

                    <ShareProjectDialog 
                      projectId={project.id} 
                      projectTitle={project.title}
                      currentWorkspaceId={project.workspace_id}
                    >
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button 
                            variant="ghost" 
                            size="sm" 
                            className="h-8 px-2 sm:px-3 hover:bg-background whitespace-nowrap"
                            style={{ 
                              color: 'var(--entity-color)',
                              borderColor: 'var(--entity-color)',
                              '--tw-ring-color': 'var(--entity-color)'
                            } as React.CSSProperties}
                            aria-label="Move project"
                          >
                            <Share2 className="h-4 w-4" />
                            <span className="ml-1 hidden xs:inline">Move</span>
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>
                          <p>Move project to workspace or make personal</p>
                        </TooltipContent>
                      </Tooltip>
                    </ShareProjectDialog>
                    
                  
                  {hasManualMilestoneOrder && (
                    <Button 
                      variant="ghost" 
                      size="sm" 
                      onClick={handleResetMilestoneOrder}
                      className="h-8 px-2 sm:px-3 hover:bg-background whitespace-nowrap text-xs"
                      style={{ 
                        color: 'var(--entity-color)',
                        borderColor: 'var(--entity-color)',
                        '--tw-ring-color': 'var(--entity-color)'
                      } as React.CSSProperties}
                      aria-label="Reset milestone order"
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
                            className="h-8 w-8 p-0"
                            style={{ color: 'var(--entity-color)' }}
                            aria-label="Choose project color"
                          >
                            <Palette className="h-4 w-4" />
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
                          <label className="text-sm font-medium">Project Color</label>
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
                            className="h-8 w-8 p-0"
                            style={{ color: 'var(--entity-color)' }}
                            aria-label="Set project dates"
                          >
                            <Calendar className="h-4 w-4" />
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
                            className="h-8 w-8 p-0 opacity-70 hover:opacity-100 text-destructive hover:text-destructive"
                            aria-label="Delete project"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </AlertDialogTrigger>
                      </TooltipTrigger>
                      <TooltipContent>
                        <p>Delete project</p>
                      </TooltipContent>
                    </Tooltip>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Delete Project</AlertDialogTitle>
                        <AlertDialogDescription>
                          Are you sure you want to delete "{project.title}"? This will also delete all milestones and checklist items within this project. This action cannot be undone.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction 
                          onClick={() => deleteProject.mutate({ projectId: project.id })}
                          className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                        >
                          Delete Project
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              </div>
            </div>
          
            <CollapsibleContent className="motion-safe:animate-accordion-down">
              <CardContent className="pt-2 sm:pt-4 px-0">
                <div className="space-y-4 relative">
                  <div 
                    className="absolute left-2 sm:left-3 top-0 bottom-0 w-0.5 bg-gradient-to-b from-transparent via-border to-transparent opacity-30"
                    style={{ backgroundColor: 'var(--entity-color)' }}
                  />
                  <DndContext
                    sensors={sensors}
                    collisionDetection={closestCenter}
                    onDragEnd={handleDragEnd}
                  >
                    <SortableContext items={sortedMilestones.map(m => m.id)} strategy={verticalListSortingStrategy}>
                      {(() => {
                        // Split milestones into active and completed
                        const activeMilestones = sortedMilestones.filter(milestone => 
                          milestone.checklist.some(item => item.status !== 'done')
                        );
                        const completedMilestones = sortedMilestones.filter(milestone => 
                          milestone.checklist.every(item => item.status === 'done') && milestone.checklist.length > 0
                        );

                        return (
                          <>
                            {/* Active Milestones */}
                            {activeMilestones.length > 0 && (
                              <div className="space-y-3">
                                <h3 className="text-sm font-medium text-muted-foreground px-6 pt-2">Active</h3>
                                {activeMilestones.map((milestone) => (
                                  <MilestoneCard
                                    key={milestone.id}
                                    milestone={milestone}
                                    project={project}
                                    onAddChecklistItem={() => onAddChecklistItem(milestone.id, milestone.title)}
                                  />
                                ))}
                              </div>
                            )}

                            {/* Completed Milestones - Now fully interactive for backtracking */}
                            {completedMilestones.length > 0 && (
                              <div className="space-y-3">
                                <h3 className="text-sm font-medium text-muted-foreground px-6 pt-2">Completed (Click to modify)</h3>
                                <div className="opacity-75 transition-opacity hover:opacity-100">
                                  {completedMilestones.map((milestone) => (
                                    <div key={milestone.id} className="relative">
                                      {/* Visual completion indicator overlay */}
                                      <div className="absolute top-2 right-2 z-10 pointer-events-none">
                                        <Badge variant="secondary" className="text-xs bg-green-100 text-green-800 border-green-200">
                                          ✓ Complete
                                        </Badge>
                                      </div>
                                      <MilestoneCard
                                        milestone={milestone}
                                        project={project}
                                        onAddChecklistItem={() => onAddChecklistItem(milestone.id, milestone.title)}
                                      />
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                            {/* Show empty state only if no milestones at all */}
                            {sortedMilestones.length === 0 && (
                              <div className="text-center py-12 mx-6">
                                <div className="w-12 h-12 mx-auto rounded-full bg-muted/20 flex items-center justify-center mb-3">
                                  <Plus className="h-6 w-6 text-muted-foreground/50" />
                                </div>
                                <p className="text-sm text-muted-foreground">
                                  No milestones yet. Add one to get started!
                                </p>
                              </div>
                            )}
                          </>
                        );
                      })()}
                    </SortableContext>
                  </DndContext>
                </div>
              </CardContent>
            </CollapsibleContent>
          </Collapsible>
        </CardHeader>
      </Card>
    </TooltipProvider>
  );
}