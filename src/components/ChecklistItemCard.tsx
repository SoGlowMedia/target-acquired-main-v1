import { useState } from 'react';
import { Play, Square, Check, Clock, Edit2, Trash2, GripVertical, UserCheck, RotateCcw, ChevronDown, FileText } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useProjectNotes } from '@/hooks/useProjectNotes';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useUpdateChecklistStatus, useUpdateChecklistEstimate, useDeleteChecklistItem, useUpdateChecklistItem } from '@/hooks/useProjectMutations';
import { useUpdateTaskAssignment } from '@/hooks/useTaskAssignment';
import { useResetTaskTime } from '@/hooks/useResetTaskTime';
import { useWorkspaceMembers } from '@/hooks/useWorkspaces';
import { ChecklistItemEditDialog } from '@/components/ChecklistItemEditDialog';
import { darkenHex } from '@/lib/colors';
import { formatTime, formatDateBadge, minutesToHours } from '@/lib/utils';
import { ChecklistItem } from '@/hooks/useProjectTree';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

type ChecklistItemCardProps = {
  item: ChecklistItem;
  projectId: string;
  milestoneId: string;
  milestoneColor: string | null;
  workspaceId?: string | null;
  onStartTimer: (updateStatus: (status: 'todo' | 'doing' | 'done') => void) => Promise<void>;
  onStopTimer: () => Promise<void>;
  isActiveTimer: boolean;
};

export function ChecklistItemCard({
  item,
  projectId,
  milestoneId,
  milestoneColor,
  workspaceId,
  onStartTimer,
  onStopTimer,
  isActiveTimer
}: ChecklistItemCardProps) {
  const [editingEstimate, setEditingEstimate] = useState(false);
  const [estimateValue, setEstimateValue] = useState(
    item.est_minutes ? minutesToHours(item.est_minutes).toString() : ''
  );
  const [showAssignee, setShowAssignee] = useState(false);
  const [showPriority, setShowPriority] = useState(false);
  
  // Drag and drop for checklist items
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };
  
  const updateStatus = useUpdateChecklistStatus();
  const updateEstimate = useUpdateChecklistEstimate();
  const deleteItem = useDeleteChecklistItem();
  const updateAssignment = useUpdateTaskAssignment();
  const resetTaskTime = useResetTaskTime();
  const updateItem = useUpdateChecklistItem();
  const navigate = useNavigate();
  const { hasNotesFor, getNotesCount, notes } = useProjectNotes();
  
  // Only fetch workspace members if we're in a workspace
  const { data: workspaceMembers = [] } = useWorkspaceMembers(workspaceId || '');

  // Check if this task has notes
  const hasNotes = hasNotesFor({ checklistItemId: item.id });
  const notesCount = getNotesCount({ checklistItemId: item.id });
  
  const itemColor = darkenHex(milestoneColor || '#6b7280', 0.25);
  const isDone = item.status === 'done';
  
  const assignedMember = workspaceMembers.find(member => member.user_id === item.assignee_id);
  
  const variance = item.est_minutes && item.actual_minutes 
    ? item.actual_minutes - item.est_minutes 
    : null;
    
  const getVarianceBadge = () => {
    if (variance === null || variance === 0) return null;
    
    const isOver = variance > 0;
    const varianceHours = minutesToHours(Math.abs(variance));
    return (
      <Badge variant={isOver ? "destructive" : "secondary"} className="text-xs">
        {isOver ? '+' : '-'}{varianceHours}h
      </Badge>
    );
  };

  const handleAssigneeChange = (assigneeId: string | null) => {
    updateAssignment.mutate({ 
      itemId: item.id, 
      assigneeId: assigneeId === 'unassigned' ? null : assigneeId 
    });
    setShowAssignee(false);
  };

  const handleStatusChange = (status: 'todo' | 'doing' | 'done') => {
    updateStatus.mutate({ itemId: item.id, status });
  };

  const handlePriorityChange = (priority: 'low' | 'medium' | 'high') => {
    updateItem.mutate({ itemId: item.id, priority, skipAutoPriority: true });
    setShowPriority(false);
  };

  const handleViewNotes = () => {
    // If there's only one note, navigate directly to view it
    if (notesCount === 1) {
      const noteForTask = notes.find(note => note.checklist_item_id === item.id);
      if (noteForTask) {
        navigate(`/knowledge?tab=notes&viewNote=${noteForTask.id}`);
        return;
      }
    }
    // If multiple notes, navigate to Knowledge page with Project Notes tab and filter by this task
    navigate(`/knowledge?tab=notes&task=${item.id}`);
  };

  const getPriorityBadge = () => {
    console.log(`Priority for "${item.title}": ${item.priority}`);
    
    if (!item.priority) return null;
    
    const priorityConfig = {
      high: { text: 'High', className: 'bg-red-100 text-red-800 border-red-200 dark:bg-red-900 dark:text-red-100 dark:border-red-800' },
      medium: { text: 'Med', className: 'bg-yellow-100 text-yellow-800 border-yellow-200 dark:bg-yellow-900 dark:text-yellow-100 dark:border-yellow-800' },
      low: { text: 'Low', className: 'bg-gray-100 text-gray-600 border-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700' }
    };
    
    const config = priorityConfig[item.priority];
    return (
      <Badge variant="outline" className={`text-xs ${config.className}`}>
        {config.text}
      </Badge>
    );
  };
  
  const handleEstimateSubmit = () => {
    const hours = estimateValue ? parseFloat(estimateValue) : null;
    if (hours !== null && (isNaN(hours) || hours <= 0)) return;
    
    const minutes = hours ? Math.round(hours * 60) : null;
    updateEstimate.mutate({ 
      itemId: item.id, 
      est_minutes: minutes 
    });
    setEditingEstimate(false);
  };
  
  const canStartTimer = !isDone && projectId && milestoneId;

  return (
    <TooltipProvider>
      <Card 
        ref={setNodeRef}
        className={`p-2 sm:p-3 ml-4 sm:ml-8 transition-all motion-safe:animate-fade-in hover:shadow-sm ${isDragging ? 'opacity-50' : ''}`}
        style={{ 
          ...style,
          '--entity-color': milestoneColor || '#6b7280',
          '--item-color': darkenHex(milestoneColor || '#6b7280', 0.25),
          borderLeftColor: 'var(--item-color)',
          borderLeftWidth: '3px'
        } as React.CSSProperties}
      >
        {(item.start_date || item.due_date) && (
          <div className="flex gap-1 mb-3">
            {item.start_date && (
              <Badge variant="outline" className="text-xs px-1.5 py-0.5 h-5">
                <span aria-label={`Start date: ${item.start_date}`}>
                  {formatDateBadge(item.start_date)}
                </span>
              </Badge>
            )}
            {item.due_date && (
              <Badge variant="outline" className="text-xs px-1.5 py-0.5 h-5">
                <span aria-label={`Due date: ${item.due_date}`}>
                  Due {formatDateBadge(item.due_date)}
                </span>
              </Badge>
            )}
          </div>
        )}
      <div className="space-y-3">
        {/* Main Content - Stack on mobile */}
        <div className="flex flex-col sm:flex-row sm:items-start gap-3">
          <div className="flex-1 min-w-0">
            {/* Title Row */}
            <div className="flex items-center gap-3 mb-3">
              <div
                {...attributes}
                {...listeners}
                className="cursor-grab active:cursor-grabbing p-1"
              >
                <GripVertical className="h-3 w-3 text-muted-foreground" />
              </div>
              <div 
                className="w-2 h-2 rounded-full flex-shrink-0"
                style={{ backgroundColor: 'var(--item-color)' }}
              />
              <Checkbox
                checked={isDone}
                onCheckedChange={(checked) => {
                  const newStatus = checked ? 'done' : 'todo';
                  handleStatusChange(newStatus);
                }}
                className="flex-shrink-0"
              />
              <h4 className={`font-medium text-left flex-1 min-w-0 ${isDone ? 'line-through text-muted-foreground' : ''}`}>
                {item.title}
              </h4>
              {isDone && <Check className="h-4 w-4 text-green-600 flex-shrink-0" />}
            </div>
            
            {/* Status and Metrics - Wrap on mobile */}
            <div className="flex flex-col xs:flex-row xs:items-center gap-2 xs:gap-3 text-sm text-muted-foreground ml-5">
              <Badge 
                variant="outline" 
                className={`w-fit text-xs px-2 py-1 ${
                  item.derived_status === 'done' ? 'bg-green-100 text-green-800 border-green-200 dark:bg-green-900 dark:text-green-100 dark:border-green-800' :
                  item.derived_status === 'doing' ? 'bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-900 dark:text-blue-100 dark:border-blue-800' :
                  'bg-gray-100 text-gray-800 border-gray-200 dark:bg-gray-800 dark:text-gray-100 dark:border-gray-700'
                }`}
              >
                {item.derived_status === 'todo' ? 'Todo' : 
                 item.derived_status === 'doing' ? 'Doing' : 'Done'}
              </Badge>

              {/* Priority selector */}
              <div className="flex items-center gap-1">
                {showPriority ? (
                  <Select value={item.priority || 'medium'} onValueChange={handlePriorityChange}>
                    <SelectTrigger className="w-20 h-6 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="low">Low</SelectItem>
                      <SelectItem value="medium">Med</SelectItem>
                      <SelectItem value="high">High</SelectItem>
                    </SelectContent>
                  </Select>
                ) : (
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-6 px-2 text-xs"
                        onClick={() => setShowPriority(true)}
                      >
                         {getPriorityBadge() || (
                           <Badge variant="outline" className="text-xs">
                             {item.priority || 'Medium'}
                           </Badge>
                         )}
                        <ChevronDown className="h-3 w-3 ml-1" />
                      </Button>
                    </PopoverTrigger>
                  </Popover>
                )}
              </div>
              
              {/* Assignee info for workspace projects */}
              {workspaceId && (
                <div className="flex items-center gap-1">
                  {showAssignee ? (
                    <Select value={item.assignee_id || 'unassigned'} onValueChange={handleAssigneeChange}>
                      <SelectTrigger className="w-32 h-6 text-xs">
                        <SelectValue placeholder="Assign to..." />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="unassigned">Unassigned</SelectItem>
                        {workspaceMembers.map((member) => (
                          <SelectItem key={member.user_id} value={member.user_id}>
                            {member.profiles?.full_name || 'Unknown User'}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 px-2 text-xs"
                      onClick={() => setShowAssignee(true)}
                    >
                      <UserCheck className="h-3 w-3 mr-1" />
                      {assignedMember?.profiles?.full_name || 'Unassigned'}
                    </Button>
                  )}
                </div>
              )}
              
              <div className="flex items-center gap-1 flex-wrap">
                <div className="flex items-center gap-1">
                  <Clock className="h-3 w-3" />
                  {editingEstimate ? (
                    <Input
                      value={estimateValue}
                      onChange={(e) => setEstimateValue(e.target.value)}
                      className="w-16 h-6 text-xs"
                      placeholder="hours"
                      type="number"
                      step="0.25"
                      min="0"
                      onBlur={handleEstimateSubmit}
                      onKeyDown={(e) => e.key === 'Enter' && handleEstimateSubmit()}
                      autoFocus
                    />
                  ) : (
                    <div className="flex items-center gap-1">
                      <span className="whitespace-nowrap">Est: {item.est_minutes ? minutesToHours(item.est_minutes) : 0}h</span>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-4 w-4 p-0"
                        onClick={() => setEditingEstimate(true)}
                      >
                        <Edit2 className="h-3 w-3" />
                      </Button>
                    </div>
                  )}
                </div>
                
                <div className="flex items-center gap-1">
                  <span className="whitespace-nowrap">Actual: {formatTime(item.actual_minutes)}</span>
                  {item.actual_minutes > 0 && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-4 w-4 p-0 opacity-60 hover:opacity-100"
                          onClick={() => resetTaskTime.mutate({ itemId: item.id })}
                          disabled={resetTaskTime.isPending}
                        >
                          <RotateCcw className="h-3 w-3" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>
                        <p>Reset logged time</p>
                      </TooltipContent>
                    </Tooltip>
                  )}
                </div>
                {getVarianceBadge()}
              </div>
            </div>
          </div>
          
          {/* Actions - Stack on small screens, row on larger */}
          <div className="flex items-center gap-1 sm:flex-col sm:gap-1 md:flex-row md:gap-1 flex-shrink-0">
            {hasNotes && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button 
                    variant="ghost" 
                    size="sm"
                    className="h-8 w-8 p-0 opacity-80 hover:opacity-100 flex-shrink-0 relative"
                    onClick={handleViewNotes}
                    aria-label={`View ${notesCount} note${notesCount !== 1 ? 's' : ''} for this task`}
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
              <ChecklistItemEditDialog item={item}>
                <TooltipTrigger asChild>
                  <Button 
                    variant="ghost" 
                    size="sm"
                    className="h-8 w-8 p-0 opacity-80 hover:opacity-100 flex-shrink-0"
                    aria-label="Edit item"
                  >
                    <Edit2 className="h-3.5 w-3.5" />
                  </Button>
                </TooltipTrigger>
              </ChecklistItemEditDialog>
              <TooltipContent>
                <p>Edit item</p>
              </TooltipContent>
            </Tooltip>
            
            {canStartTimer && (
              <Button
                variant={isActiveTimer ? "destructive" : "default"}
                size="sm"
                onClick={isActiveTimer ? onStopTimer : () => onStartTimer(handleStatusChange)}
                disabled={updateStatus.isPending}
                className="h-8 px-2 text-xs whitespace-nowrap flex-shrink-0"
                style={{ 
                  backgroundColor: isActiveTimer ? undefined : 'var(--entity-color)',
                  borderColor: isActiveTimer ? undefined : 'var(--entity-color)'
                }}
              >
                {isActiveTimer ? (
                  <>
                    <Square className="h-3 w-3 mr-1" />
                    <span className="hidden xs:inline">Stop</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3 w-3 mr-1" />
                    <span className="hidden xs:inline">Start</span>
                  </>
                )}
              </Button>
            )}
            
            <AlertDialog>
              <Tooltip>
                <TooltipTrigger asChild>
                  <AlertDialogTrigger asChild>
                    <Button 
                      variant="ghost" 
                      size="sm"
                      className="h-8 w-8 p-0 opacity-60 hover:opacity-100 text-destructive hover:text-destructive flex-shrink-0"
                      aria-label="Delete item"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </AlertDialogTrigger>
                </TooltipTrigger>
                <TooltipContent>
                  <p>Delete item</p>
                </TooltipContent>
              </Tooltip>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Delete Checklist Item</AlertDialogTitle>
                  <AlertDialogDescription>
                    Are you sure you want to delete "{item.title}"? This action cannot be undone.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction 
                    onClick={() => deleteItem.mutate({ itemId: item.id })}
                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  >
                    Delete Item
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </div>
      </div>
    </Card>
    </TooltipProvider>
  );
}