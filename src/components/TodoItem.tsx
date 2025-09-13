import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { CheckCircle2, Circle, MoreHorizontal, Edit, Trash, Calendar, Link } from 'lucide-react';
import { Todo, useUpdateTodo, useDeleteTodo } from '@/hooks/useTodos';
import { TodoEditDialog } from '@/components/TodoEditDialog';
import { format } from 'date-fns';
import { useGuardedQuery } from '@/lib/guardedQuery';
import { supabase } from '@/integrations/supabase/client';

interface TodoItemProps {
  todo: Todo;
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

export function TodoItem({ todo }: TodoItemProps) {
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const updateTodo = useUpdateTodo();
  const deleteTodo = useDeleteTodo();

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
      enabled: !!(todo.project_id || todo.milestone_id || todo.checklist_item_id)
    }
  );

  const toggleCompleted = () => {
    updateTodo.mutate({
      id: todo.id,
      data: { completed: !todo.completed }
    });
  };

  const handleDelete = () => {
    if (window.confirm('Are you sure you want to delete this todo?')) {
      deleteTodo.mutate(todo.id);
    }
  };

  return (
    <div className="flex items-start gap-3 p-3 rounded-lg border bg-card hover:bg-muted/50 transition-colors">
      <button 
        onClick={toggleCompleted}
        className="flex-shrink-0 mt-0.5"
        disabled={updateTodo.isPending}
      >
        {todo.completed ? (
          <CheckCircle2 className="w-5 h-5 text-green-600" />
        ) : (
          <Circle className="w-5 h-5 text-muted-foreground hover:text-foreground" />
        )}
      </button>

      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-2">
          <h4 
            className={`font-medium ${
              todo.completed ? 'line-through text-muted-foreground' : ''
            }`}
          >
            {todo.title}
          </h4>
          
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="sm">
                <MoreHorizontal className="w-4 h-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => setIsEditDialogOpen(true)}>
                <Edit className="w-4 h-4 mr-2" />
                Edit
              </DropdownMenuItem>
              <DropdownMenuItem 
                onClick={handleDelete}
                className="text-destructive"
              >
                <Trash className="w-4 h-4 mr-2" />
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {todo.description && (
          <p className={`text-sm mt-1 ${
            todo.completed ? 'text-muted-foreground' : 'text-muted-foreground'
          }`}>
            {todo.description}
          </p>
        )}

        <div className="flex items-center gap-2 mt-2">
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
      </div>

      <TodoEditDialog 
        open={isEditDialogOpen}
        onOpenChange={setIsEditDialogOpen}
        todo={todo}
      />
    </div>
  );
}