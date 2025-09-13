import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { MoreHorizontal, Plus, Edit, Trash, CheckCircle2, Circle, FolderOpen, Target, ChevronDown, ChevronRight, Calendar, Link } from 'lucide-react';
import { TodoList, useDeleteTodoList } from '@/hooks/useTodoLists';
import { useTodos, useUpdateTodo, useDeleteTodo, Todo } from '@/hooks/useTodos';
import { TodoItem } from '@/components/TodoItem';
import { TodoCreateDialog } from '@/components/TodoCreateDialog';
import { TodoListEditDialog } from '@/components/TodoListEditDialog';
import { TodoEditDialog } from '@/components/TodoEditDialog';
import { useGuardedQuery } from '@/lib/guardedQuery';
import { supabase } from '@/integrations/supabase/client';
import { format } from 'date-fns';

interface TodoListCardProps {
  todoList: TodoList;
}

export function TodoListCard({ todoList }: TodoListCardProps) {
  const [showCreateTodo, setShowCreateTodo] = useState(false);
  const [showEditList, setShowEditList] = useState(false);
  const [expandedTodos, setExpandedTodos] = useState<Set<string>>(new Set());
  
  const { data: todos = [] } = useTodos(todoList.id);
  const deleteTodoList = useDeleteTodoList();
  const updateTodo = useUpdateTodo();
  const deleteTodo = useDeleteTodo();

  // Fetch project and milestone names for display
  const { data: projectInfo } = useGuardedQuery(
    async () => {
      if (!todoList.project_id) return null;
      
      const { data, error } = await supabase
        .from('projects')
        .select(`
          id,
          title,
          milestones!inner (
            id,
            title
          )
        `)
        .eq('id', todoList.project_id)
        .single();
      
      if (error) throw error;
      return data;
    },
    { deps: ['project-info', todoList.project_id], enabled: !!todoList.project_id }
  );

  const linkedMilestone = projectInfo?.milestones?.find(m => m.id === todoList.milestone_id);

  const completedTodos = todos.filter(todo => todo.completed).length;
  const totalTodos = todos.length;
  const progress = totalTodos > 0 ? (completedTodos / totalTodos) * 100 : 0;

  const handleDeleteList = () => {
    if (window.confirm('Are you sure you want to delete this todo list? This action cannot be undone.')) {
      deleteTodoList.mutate(todoList.id);
    }
  };

  const toggleTodo = (todoId: string, completed: boolean) => {
    updateTodo.mutate({
      id: todoId,
      data: { completed }
    });
  };

  const toggleExpanded = (todoId: string) => {
    const newExpanded = new Set(expandedTodos);
    if (newExpanded.has(todoId)) {
      newExpanded.delete(todoId);
    } else {
      newExpanded.add(todoId);
    }
    setExpandedTodos(newExpanded);
  };

  return (
    <>
      <Card className="h-fit">
        <CardHeader className="pb-3">
          <div className="flex items-start justify-between">
            <div className="flex-1 min-w-0">
              <CardTitle 
                className="text-lg font-medium truncate"
                style={{ color: todoList.color ? `hsl(${todoList.color})` : undefined }}
              >
                {todoList.title}
              </CardTitle>
              {todoList.description && (
                <p className="text-sm text-muted-foreground mt-1 line-clamp-2">
                  {todoList.description}
                </p>
              )}
              
              {/* Show linkage information */}
              {projectInfo && (
                <div className="flex items-center gap-2 mt-2 text-xs text-muted-foreground">
                  <FolderOpen className="w-3 h-3" />
                  <span>{projectInfo.title}</span>
                  {linkedMilestone && (
                    <>
                      <span>→</span>
                      <Target className="w-3 h-3" />
                      <span>{linkedMilestone.title}</span>
                    </>
                  )}
                </div>
              )}
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm">
                  <MoreHorizontal className="w-4 h-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => setShowEditList(true)}>
                  <Edit className="w-4 h-4 mr-2" />
                  Edit
                </DropdownMenuItem>
                <DropdownMenuItem 
                  onClick={handleDeleteList}
                  className="text-destructive"
                >
                  <Trash className="w-4 h-4 mr-2" />
                  Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          
          <div className="flex items-center justify-between">
            <Badge variant="secondary" className="text-xs">
              {completedTodos}/{totalTodos} completed
            </Badge>
            {totalTodos > 0 && (
              <div className="w-24">
                <Progress value={progress} className="h-1.5" />
              </div>
            )}
          </div>
        </CardHeader>

        <CardContent className="space-y-2">
          <div className="max-h-80 overflow-y-auto space-y-1">
            {todos.slice(0, 5).map((todo) => (
              <ExpandableTodoItem
                key={todo.id}
                todo={todo}
                isExpanded={expandedTodos.has(todo.id)}
                onToggleExpanded={() => toggleExpanded(todo.id)}
                onToggleCompleted={() => toggleTodo(todo.id, !todo.completed)}
                onDelete={deleteTodo.mutate}
              />
            ))}
            {todos.length > 5 && (
              <div className="text-xs text-muted-foreground text-center py-1">
                +{todos.length - 5} more tasks
              </div>
            )}
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowCreateTodo(true)}
            className="w-full mt-3"
          >
            <Plus className="w-4 h-4 mr-2" />
            Add Task
          </Button>
        </CardContent>
      </Card>

      <TodoCreateDialog
        open={showCreateTodo}
        onOpenChange={setShowCreateTodo}
        todoListId={todoList.id}
        defaultProjectId={todoList.project_id || undefined}
        defaultMilestoneId={todoList.milestone_id || undefined}
        defaultChecklistItemId={undefined}
      />

      <TodoListEditDialog
        open={showEditList}
        onOpenChange={setShowEditList}
        todoList={todoList}
      />
    </>
  );
}

interface ExpandableTodoItemProps {
  todo: Todo;
  isExpanded: boolean;
  onToggleExpanded: () => void;
  onToggleCompleted: () => void;
  onDelete: (todoId: string) => void;
}

const priorityColors = {
  low: 'bg-blue-500',
  medium: 'bg-yellow-500',
  high: 'bg-red-500',
};

const priorityLabels = {
  low: 'Low',
  medium: 'Med',
  high: 'High',
};

function ExpandableTodoItem({ todo, isExpanded, onToggleExpanded, onToggleCompleted, onDelete }: ExpandableTodoItemProps) {
  const [showEditDialog, setShowEditDialog] = useState(false);
  // Fetch linked project/milestone/task details
  const { data: linkageData } = useGuardedQuery(
    async () => {
      if (!todo.project_id && !todo.milestone_id && !todo.checklist_item_id) {
        return null;
      }

      let query = supabase.from('projects').select(`
        id,
        title,
        milestones (
          id,
          title,
          checklist_items (
            id,
            title
          )
        )
      `);

      if (todo.project_id) {
        query = query.eq('id', todo.project_id);
      }

      const { data, error } = await query;
      if (error) throw error;

      const project = data?.[0];
      const milestone = project?.milestones?.find((m: any) => m.id === todo.milestone_id);
      const checklistItem = milestone?.checklist_items?.find((c: any) => c.id === todo.checklist_item_id);

      return {
        project: project ? { id: project.id, title: project.title } : null,
        milestone: milestone ? { id: milestone.id, title: milestone.title } : null,
        checklistItem: checklistItem ? { id: checklistItem.id, title: checklistItem.title } : null,
      };
    },
    { 
      deps: ['todo-linkage', todo.id, todo.project_id, todo.milestone_id, todo.checklist_item_id],
      enabled: !!(todo.project_id || todo.milestone_id || todo.checklist_item_id) && isExpanded
    }
  );

  const hasExpandableContent = todo.description || todo.due_date || (todo.completed && todo.completed_at) || 
    (todo.project_id || todo.milestone_id || todo.checklist_item_id);

  const handleDelete = () => {
    if (window.confirm('Are you sure you want to delete this todo?')) {
      onDelete(todo.id);
    }
  };

  return (
    <>
      <Collapsible open={isExpanded} onOpenChange={onToggleExpanded}>
        <div className="flex items-start gap-2 p-2 rounded hover:bg-muted/50 group">
        <button 
          onClick={onToggleCompleted}
          className="flex-shrink-0 mt-0.5"
        >
          {todo.completed ? (
            <CheckCircle2 className="w-4 h-4 text-green-600" />
          ) : (
            <Circle className="w-4 h-4 text-muted-foreground" />
          )}
        </button>
        
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1">
            {hasExpandableContent && (
              <CollapsibleTrigger asChild>
                <button className="flex items-center gap-1 flex-1 text-left group/trigger">
                  {isExpanded ? (
                    <ChevronDown className="w-3 h-3 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                  ) : (
                    <ChevronRight className="w-3 h-3 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                  )}
                  <span 
                    className={`text-sm truncate ${
                      todo.completed ? 'line-through text-muted-foreground' : ''
                    }`}
                  >
                    {todo.title}
                  </span>
                </button>
              </CollapsibleTrigger>
            )}
            
            {!hasExpandableContent && (
              <span 
                className={`text-sm truncate flex-1 ${
                  todo.completed ? 'line-through text-muted-foreground' : ''
                }`}
              >
                {todo.title}
              </span>
            )}
            
            <div className="flex items-center gap-1 flex-shrink-0">
              {todo.priority === 'high' && (
                <div className="w-2 h-2 bg-red-500 rounded-full" />
              )}
              {todo.priority === 'medium' && (
                <div className="w-2 h-2 bg-yellow-500 rounded-full" />
              )}
              {todo.priority === 'low' && (
                <div className="w-2 h-2 bg-blue-500 rounded-full" />
              )}
              
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="sm" className="h-6 w-6 p-0 opacity-0 group-hover:opacity-100 transition-opacity">
                    <MoreHorizontal className="h-3 w-3" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => setShowEditDialog(true)}>
                    <Edit className="h-3 w-3 mr-2" />
                    Edit
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={handleDelete} className="text-destructive">
                    <Trash className="h-3 w-3 mr-2" />
                    Delete
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
          
          <CollapsibleContent className="mt-2 pl-4 space-y-2">
            {todo.description && (
              <p className="text-xs text-muted-foreground">
                {todo.description}
              </p>
            )}
            
            <div className="flex flex-wrap items-center gap-2">
              <Badge 
                variant="secondary" 
                className={`text-xs ${priorityColors[todo.priority]}`}
              >
                {priorityLabels[todo.priority]}
              </Badge>

              {todo.due_date && (
                <div className="flex items-center gap-1 text-xs text-muted-foreground">
                  <Calendar className="w-3 h-3" />
                  {format(new Date(todo.due_date), 'MMM d')}
                </div>
              )}

              {todo.completed && todo.completed_at && (
                <div className="text-xs text-muted-foreground">
                  Completed {format(new Date(todo.completed_at), 'MMM d, h:mm a')}
                </div>
              )}

              {linkageData && (linkageData.project || linkageData.milestone || linkageData.checklistItem) && (
                <div className="flex items-center gap-1 text-xs text-muted-foreground">
                  <Link className="w-3 h-3" />
                  <span>
                    {linkageData.checklistItem?.title || 
                     linkageData.milestone?.title || 
                     linkageData.project?.title}
                  </span>
                </div>
              )}
            </div>
          </CollapsibleContent>
        </div>
      </div>
    </Collapsible>
    
    <TodoEditDialog
      open={showEditDialog}
      onOpenChange={setShowEditDialog}
      todo={todo}
    />
  </>
  );
}