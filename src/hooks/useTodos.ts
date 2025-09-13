import { useGuardedQuery } from '@/lib/guardedQuery';
import { supabase } from '@/integrations/supabase/client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from '@/hooks/use-toast';

export interface Todo {
  id: string;
  todo_list_id: string;
  title: string;
  description?: string;
  completed: boolean;
  completed_at?: string;
  priority: 'low' | 'medium' | 'high';
  due_date?: string;
  project_id?: string;
  milestone_id?: string;
  checklist_item_id?: string;
  order_index: number;
  created_at: string;
  updated_at: string;
}

export interface CreateTodoData {
  todo_list_id: string;
  title: string;
  description?: string;
  priority?: 'low' | 'medium' | 'high';
  due_date?: string;
  project_id?: string;
  milestone_id?: string;
  checklist_item_id?: string;
}

export interface UpdateTodoData {
  title?: string;
  description?: string;
  completed?: boolean;
  priority?: 'low' | 'medium' | 'high';
  due_date?: string;
  project_id?: string;
  milestone_id?: string;
  checklist_item_id?: string;
  order_index?: number;
}

export function useTodos(todoListId?: string) {
  return useGuardedQuery(
    async () => {
      let query = supabase
        .from('todos')
        .select('*');

      if (todoListId) {
        query = query.eq('todo_list_id', todoListId);
      }

      const { data, error } = await query.order('order_index', { ascending: true });

      if (error) throw error;
      return data as Todo[];
    },
    { deps: ['todos', todoListId] }
  );
}

export function useCreateTodo() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: CreateTodoData) => {
      const { data: result, error } = await supabase
        .from('todos')
        .insert(data)
        .select()
        .single();

      if (error) throw error;
      return result;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['gq', 'todos'] });
      toast({
        title: 'Success',
        description: 'Todo created successfully',
      });
    },
    onError: (error) => {
      console.error('Error creating todo:', error);
      toast({
        title: 'Error',
        description: 'Failed to create todo',
        variant: 'destructive',
      });
    },
  });
}

export function useUpdateTodo() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, data }: { id: string; data: UpdateTodoData }) => {
      const updateData: any = { ...data };
      
      // Set completed_at when marking as completed
      if (data.completed === true) {
        updateData.completed_at = new Date().toISOString();
      } else if (data.completed === false) {
        updateData.completed_at = null;
      }

      const { data: result, error } = await supabase
        .from('todos')
        .update(updateData)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      return result;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['gq', 'todos'] });
    },
    onError: (error) => {
      console.error('Error updating todo:', error);
      toast({
        title: 'Error',
        description: 'Failed to update todo',
        variant: 'destructive',
      });
    },
  });
}

export function useDeleteTodo() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('todos')
        .delete()
        .eq('id', id);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['gq', 'todos'] });
      toast({
        title: 'Success',
        description: 'Todo deleted successfully',
      });
    },
    onError: (error) => {
      console.error('Error deleting todo:', error);
      toast({
        title: 'Error',
        description: 'Failed to delete todo',
        variant: 'destructive',
      });
    },
  });
}