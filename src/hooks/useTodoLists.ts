import { useGuardedQuery } from '@/lib/guardedQuery';
import { supabase } from '@/integrations/supabase/client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from '@/hooks/use-toast';

export interface TodoList {
  id: string;
  user_id: string;
  title: string;
  description?: string;
  color?: string;
  project_id?: string;
  milestone_id?: string;
  order_index: number;
  created_at: string;
  updated_at: string;
}

export interface CreateTodoListData {
  title: string;
  description?: string;
  color?: string;
  project_id?: string;
  milestone_id?: string;
}

export interface UpdateTodoListData {
  title?: string;
  description?: string;
  color?: string;
  project_id?: string;
  milestone_id?: string;
  order_index?: number;
}

export function useTodoLists() {
  return useGuardedQuery(
    async () => {
      const { data, error } = await supabase
        .from('todo_lists')
        .select('*')
        .order('order_index', { ascending: true });

      if (error) throw error;
      return data as TodoList[];
    },
    { deps: ['todo-lists'] }
  );
}

export function useCreateTodoList() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: CreateTodoListData) => {
      // Ensure user is authenticated before proceeding
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      
      if (authError) {
        throw new Error('Authentication error: ' + authError.message);
      }
      
      if (!user) {
        throw new Error('You must be signed in to create a todo list');
      }

      const { data: result, error } = await supabase
        .from('todo_lists')
        .insert({
          ...data,
          user_id: user.id,
        })
        .select()
        .single();

      if (error) throw error;
      return result;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['gq', 'todo-lists'] });
      toast({
        title: 'Success',
        description: 'Todo list created successfully',
      });
    },
    onError: (error: any) => {
      console.error('Error creating todo list:', error);
      toast({
        title: 'Error',
        description: error.message || 'Failed to create todo list',
        variant: 'destructive',
      });
    },
  });
}

export function useUpdateTodoList() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, data }: { id: string; data: UpdateTodoListData }) => {
      const { data: result, error } = await supabase
        .from('todo_lists')
        .update(data)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      return result;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['gq', 'todo-lists'] });
      queryClient.invalidateQueries({ queryKey: ['gq', 'todos'] });
      toast({
        title: 'Success',
        description: 'Todo list updated successfully',
      });
    },
    onError: (error) => {
      console.error('Error updating todo list:', error);
      toast({
        title: 'Error',
        description: 'Failed to update todo list',
        variant: 'destructive',
      });
    },
  });
}

export function useDeleteTodoList() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('todo_lists')
        .delete()
        .eq('id', id);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['gq', 'todo-lists'] });
      queryClient.invalidateQueries({ queryKey: ['gq', 'todos'] });
      toast({
        title: 'Success',
        description: 'Todo list deleted successfully',
      });
    },
    onError: (error) => {
      console.error('Error deleting todo list:', error);
      toast({
        title: 'Error',
        description: 'Failed to delete todo list',
        variant: 'destructive',
      });
    },
  });
}