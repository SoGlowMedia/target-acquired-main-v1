import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { isValidHex } from '@/lib/colors';
import { useAuth } from '@/contexts/AuthProvider';
import { calculatePriorityFromDueDate } from '@/lib/priorityUtils';

export function useCreateProject() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { user } = useAuth();
  
  return useMutation({
    mutationFn: async ({ 
      title, 
      color,
      start_date,
      due_date,
      workspace_id 
    }: { 
      title: string; 
      color?: string;
      start_date?: string | null;
      due_date?: string | null;
      workspace_id?: string | null;
    }) => {
      if (!user?.id) {
        throw new Error('User must be authenticated');
      }
      
      if (color && !isValidHex(color)) {
        throw new Error('Invalid hex color format');
      }
      
      if (start_date && due_date && start_date > due_date) {
        throw new Error('Start date must be before due date');
      }
      
      const { data, error } = await supabase
        .from('projects')
        .insert({
          title,
          color: color || null,
          start_date: start_date || null,
          due_date: due_date || null,
          workspace_id: workspace_id || null,
          owner_id: user.id
        })
        .select()
        .single();
      
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['gq'] });
      toast({ title: 'Project created successfully' });
    },
    onError: (error) => {
      toast({ 
        title: 'Failed to create project', 
        description: error.message,
        variant: 'destructive' 
      });
    }
  });
}

export function useCreateMilestone() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: async ({ 
      project_id,
      title, 
      color,
      start_date,
      due_date,
      order_index
    }: { 
      project_id: string;
      title: string; 
      color?: string;
      start_date?: string | null;
      due_date?: string | null;
      order_index?: number;
    }) => {
      if (color && !isValidHex(color)) {
        throw new Error('Invalid hex color format');
      }
      
      if (start_date && due_date && start_date > due_date) {
        throw new Error('Start date must be before due date');
      }
      
      const { data, error } = await supabase
        .from('milestones')
        .insert({
          project_id,
          title,
          color: color || null,
          start_date: start_date || null,
          due_date: due_date || null,
          order_index: order_index || 0
        })
        .select()
        .single();
      
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['gq'] });
      toast({ title: 'Milestone created successfully' });
    },
    onError: (error) => {
      toast({ 
        title: 'Failed to create milestone', 
        description: error.message,
        variant: 'destructive' 
      });
    }
  });
}

export function useCreateChecklistItem() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: async ({ 
      milestone_id,
      title, 
      est_minutes,
      order_index,
      start_date,
      due_date
    }: { 
      milestone_id: string;
      title: string; 
      est_minutes?: number | null;
      order_index?: number;
      start_date?: string | null;
      due_date?: string | null;
    }) => {
      // Automatically calculate priority based on due date
      const calculatedPriority = calculatePriorityFromDueDate(due_date || null);
      
      const { data, error } = await supabase
        .from('checklist_items')
        .insert({
          milestone_id,
          title,
          est_minutes: est_minutes || null,
          order_index: order_index || 0,
          start_date: start_date || null,
          due_date: due_date || null,
          priority: calculatedPriority || 'medium', // Default to medium if no due date
          status: 'todo'
        })
        .select()
        .single();
      
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['gq'] });
      toast({ title: 'Checklist item created successfully' });
    },
    onError: (error) => {
      toast({ 
        title: 'Failed to create checklist item', 
        description: error.message,
        variant: 'destructive' 
      });
    }
  });
}

export function useUpdateProjectColor() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: async ({ projectId, color }: { projectId: string; color: string }) => {
      if (!isValidHex(color)) {
        throw new Error('Invalid hex color format');
      }
      
      const { error } = await supabase
        .from('projects')
        .update({ color })
        .eq('id', projectId);
      
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['gq'] });
      toast({ title: 'Project color updated' });
    },
    onError: (error) => {
      toast({ 
        title: 'Failed to update color', 
        description: error.message,
        variant: 'destructive' 
      });
    }
  });
}

export function useUpdateMilestoneColor() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: async ({ milestoneId, color }: { milestoneId: string; color: string }) => {
      if (!isValidHex(color)) {
        throw new Error('Invalid hex color format');
      }
      
      const { error } = await supabase
        .from('milestones')
        .update({ color } as any)
        .eq('id', milestoneId);
      
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['gq'] });
      toast({ title: 'Milestone color updated' });
    },
    onError: (error) => {
      toast({ 
        title: 'Failed to update color', 
        description: error.message,
        variant: 'destructive' 
      });
    }
  });
}

export function useUpdateProjectDates() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: async ({ 
      projectId, 
      start_date, 
      due_date 
    }: { 
      projectId: string; 
      start_date: string | null; 
      due_date: string | null; 
    }) => {
      if (start_date && due_date && start_date > due_date) {
        throw new Error('Start date must be before due date');
      }
      
      const { error } = await supabase
        .from('projects')
        .update({ start_date, due_date })
        .eq('id', projectId);
      
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['gq'] });
      toast({ title: 'Project dates updated' });
    },
    onError: (error) => {
      toast({ 
        title: 'Failed to update dates', 
        description: error.message,
        variant: 'destructive' 
      });
    }
  });
}

export function useUpdateMilestoneDates() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: async ({ 
      milestoneId, 
      start_date, 
      due_date,
      projectStartDate,
      projectDueDate
    }: { 
      milestoneId: string; 
      start_date: string | null; 
      due_date: string | null; 
      projectStartDate: string | null;
      projectDueDate: string | null;
    }) => {
      // Validate milestone dates are within project range
      if (start_date && projectStartDate && start_date < projectStartDate) {
        throw new Error('Milestone start date must be after project start date');
      }
      if (due_date && projectDueDate && due_date > projectDueDate) {
        throw new Error('Milestone due date must be before project due date');
      }
      if (start_date && due_date && start_date > due_date) {
        throw new Error('Milestone start date must be before due date');
      }
      
      const { error } = await supabase
        .from('milestones')
        .update({ start_date, due_date })
        .eq('id', milestoneId);
      
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['gq'] });
      toast({ title: 'Milestone dates updated' });
    },
    onError: (error) => {
      toast({ 
        title: 'Failed to update dates', 
        description: error.message,
        variant: 'destructive' 
      });
    }
  });
}

export function useUpdateChecklistStatus() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: async ({ 
      itemId, 
      status 
    }: { 
      itemId: string; 
      status: 'todo' | 'doing' | 'done'; 
    }) => {
      const update: any = { status };
      if (status === 'done') {
        update.completed_at = new Date().toISOString();
      } else {
        update.completed_at = null;
      }
      
      const { error } = await supabase
        .from('checklist_items')
        .update(update)
        .eq('id', itemId);
      
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['gq'] });
    },
    onError: (error) => {
      toast({ 
        title: 'Failed to update status', 
        description: error.message,
        variant: 'destructive' 
      });
    }
  });
}

export function useUpdateChecklistEstimate() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: async ({ 
      itemId, 
      est_minutes 
    }: { 
      itemId: string; 
      est_minutes: number | null; 
    }) => {
      const { error } = await supabase
        .from('checklist_items')
        .update({ est_minutes })
        .eq('id', itemId);
      
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['gq'] });
      toast({ title: 'Estimate updated' });
    },
    onError: (error) => {
      toast({ 
        title: 'Failed to update estimate', 
        description: error.message,
        variant: 'destructive' 
      });
    }
  });
}

export function useUpdateProjectTitle() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: async ({ 
      projectId, 
      title 
    }: { 
      projectId: string; 
      title: string; 
    }) => {
      if (!title.trim()) {
        throw new Error('Project title cannot be empty');
      }
      
      const { error } = await supabase
        .from('projects')
        .update({ title: title.trim() })
        .eq('id', projectId);
      
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['gq'] });
      toast({ title: 'Project title updated successfully' });
    },
    onError: (error) => {
      toast({ 
        title: 'Failed to update project title', 
        description: error.message,
        variant: 'destructive' 
      });
    }
  });
}

export function useUpdateMilestoneTitle() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: async ({ 
      milestoneId, 
      title 
    }: { 
      milestoneId: string; 
      title: string; 
    }) => {
      if (!title.trim()) {
        throw new Error('Milestone title cannot be empty');
      }
      
      const { error } = await supabase
        .from('milestones')
        .update({ title: title.trim() })
        .eq('id', milestoneId);
      
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['gq'] });
      toast({ title: 'Milestone title updated successfully' });
    },
    onError: (error) => {
      toast({ 
        title: 'Failed to update milestone title', 
        description: error.message,
        variant: 'destructive' 
      });
    }
  });
}

export function useUpdateChecklistItem() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: async ({ 
      itemId, 
      title,
      est_minutes,
      start_date,
      due_date,
      priority,
      skipAutoPriority = false
    }: { 
      itemId: string; 
      title?: string;
      est_minutes?: number | null;
      start_date?: string | null;
      due_date?: string | null;
      priority?: 'low' | 'medium' | 'high';
      skipAutoPriority?: boolean; // Flag to skip automatic priority calculation
    }) => {
      if (start_date && due_date && start_date > due_date) {
        throw new Error('Start date must be before due date');
      }
      
      const updates: any = {};
      if (title !== undefined) updates.title = title;
      if (est_minutes !== undefined) updates.est_minutes = est_minutes;
      if (start_date !== undefined) updates.start_date = start_date;
      if (due_date !== undefined) {
        updates.due_date = due_date;
        // Automatically calculate priority when due date changes, unless manually overridden
        if (!skipAutoPriority && priority === undefined) {
          const calculatedPriority = calculatePriorityFromDueDate(due_date);
          if (calculatedPriority) {
            updates.priority = calculatedPriority;
          }
        }
      }
      if (priority !== undefined) updates.priority = priority;
      
      const { error } = await supabase
        .from('checklist_items')
        .update(updates)
        .eq('id', itemId);
      
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['gq'] });
      toast({ title: 'Checklist item updated successfully' });
    },
    onError: (error) => {
      toast({ 
        title: 'Failed to update checklist item', 
        description: error.message,
        variant: 'destructive' 
      });
    }
  });
}

export function useDeleteProject() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: async ({ projectId }: { projectId: string }) => {
      const { error } = await supabase
        .from('projects')
        .delete()
        .eq('id', projectId);
      
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['gq'] });
      toast({ title: 'Project deleted successfully' });
    },
    onError: (error) => {
      toast({ 
        title: 'Failed to delete project', 
        description: error.message,
        variant: 'destructive' 
      });
    }
  });
}

export function useDeleteMilestone() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: async ({ milestoneId }: { milestoneId: string }) => {
      const { error } = await supabase
        .from('milestones')
        .delete()
        .eq('id', milestoneId);
      
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['gq'] });
      toast({ title: 'Milestone deleted successfully' });
    },
    onError: (error) => {
      toast({ 
        title: 'Failed to delete milestone', 
        description: error.message,
        variant: 'destructive' 
      });
    }
  });
}

export function useDeleteChecklistItem() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: async ({ itemId }: { itemId: string }) => {
      const { error } = await supabase
        .from('checklist_items')
        .delete()
        .eq('id', itemId);
      
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['gq'] });
      toast({ title: 'Checklist item deleted successfully' });
    },
    onError: (error) => {
      toast({ 
        title: 'Failed to delete checklist item', 
        description: error.message,
        variant: 'destructive' 
      });
    }
  });
}

// Order management mutations for drag and drop
export function useUpdateProjectOrder() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: async ({ 
      orderUpdates 
    }: { 
      orderUpdates: { id: string; order_index: number | null }[]
    }) => {
      // Update multiple projects in a single transaction
      const promises = orderUpdates.map(({ id, order_index }) =>
        supabase
          .from('projects')
          .update({ order_index } as any)
          .eq('id', id)
      );
      
      const results = await Promise.all(promises);
      const errors = results.filter(result => result.error);
      
      if (errors.length > 0) {
        throw errors[0].error;
      }
    },
    onMutate: async ({ orderUpdates }) => {
      // Cancel any outgoing refetches
      await queryClient.cancelQueries({ queryKey: ['gq'] });

      // Snapshot the previous value
      const previousData = queryClient.getQueryData(['gq', 'project-tree']);

      // Optimistically update to the new value
      queryClient.setQueryData(['gq', 'project-tree'], (old: any) => {
        if (!old) return old;
        
        // Create order updates map
        const orderMap = orderUpdates.reduce((acc, update) => {
          acc[update.id] = update.order_index;
          return acc;
        }, {} as Record<string, number | null>);
        
        // Update projects with new order indices
        return old.map((project: any) => {
          if (orderMap.hasOwnProperty(project.id)) {
            return { ...project, order_index: orderMap[project.id] };
          }
          return project;
        });
      });

      // Return a context object with the snapshotted value
      return { previousData };
    },
    onError: (err, orderUpdates, context) => {
      // If the mutation fails, use the context returned from onMutate to roll back
      queryClient.setQueryData(['gq', 'project-tree'], context?.previousData);
      toast({ 
        title: 'Failed to update project order', 
        description: err.message,
        variant: 'destructive' 
      });
    },
    onSettled: () => {
      // Always refetch after error or success to sync with server
      queryClient.invalidateQueries({ queryKey: ['gq'] });
    }
  });
}

export function useUpdateMilestoneOrder() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: async ({ 
      orderUpdates 
    }: { 
      orderUpdates: { id: string; order_index: number | null }[]
    }) => {
      // Update multiple milestones in a single transaction
      const promises = orderUpdates.map(({ id, order_index }) =>
        supabase
          .from('milestones')
          .update({ order_index } as any)
          .eq('id', id)
      );
      
      const results = await Promise.all(promises);
      const errors = results.filter(result => result.error);
      
      if (errors.length > 0) {
        throw errors[0].error;
      }
    },
    onMutate: async ({ orderUpdates }) => {
      // Cancel any outgoing refetches
      await queryClient.cancelQueries({ queryKey: ['gq'] });

      // Snapshot the previous value
      const previousData = queryClient.getQueryData(['gq', 'project-tree']);

      // Optimistically update to the new value
      queryClient.setQueryData(['gq', 'project-tree'], (old: any) => {
        if (!old) return old;
        
        // Create order updates map
        const orderMap = orderUpdates.reduce((acc, update) => {
          acc[update.id] = update.order_index;
          return acc;
        }, {} as Record<string, number | null>);
        
        // Update milestones with new order indices
        return old.map((project: any) => ({
          ...project,
          milestones: project.milestones.map((milestone: any) => {
            if (orderMap.hasOwnProperty(milestone.id)) {
              return { ...milestone, order_index: orderMap[milestone.id] };
            }
            return milestone;
          })
        }));
      });

      // Return a context object with the snapshotted value
      return { previousData };
    },
    onError: (err, orderUpdates, context) => {
      // If the mutation fails, use the context returned from onMutate to roll back
      queryClient.setQueryData(['gq', 'project-tree'], context?.previousData);
      toast({ 
        title: 'Failed to update milestone order', 
        description: err.message,
        variant: 'destructive' 
      });
    },
    onSettled: () => {
      // Always refetch after error or success to sync with server
      queryClient.invalidateQueries({ queryKey: ['gq'] });
    }
  });
}

export function useUpdateChecklistItemOrder() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: async ({ 
      orderUpdates 
    }: { 
      orderUpdates: { id: string; order_index: number | null }[]
    }) => {
      // Update multiple checklist items in a single transaction
      const promises = orderUpdates.map(({ id, order_index }) =>
        supabase
          .from('checklist_items')
          .update({ order_index } as any)
          .eq('id', id)
      );
      
      const results = await Promise.all(promises);
      const errors = results.filter(result => result.error);
      
      if (errors.length > 0) {
        throw errors[0].error;
      }
    },
    onMutate: async ({ orderUpdates }) => {
      // Cancel any outgoing refetches
      await queryClient.cancelQueries({ queryKey: ['gq'] });

      // Snapshot the previous value
      const previousData = queryClient.getQueryData(['gq', 'project-tree']);

      // Optimistically update to the new value
      queryClient.setQueryData(['gq', 'project-tree'], (old: any) => {
        if (!old) return old;
        
        // Create order updates map
        const orderMap = orderUpdates.reduce((acc, update) => {
          acc[update.id] = update.order_index;
          return acc;
        }, {} as Record<string, number | null>);
        
        // Update checklist items with new order indices
        return old.map((project: any) => ({
          ...project,
          milestones: project.milestones.map((milestone: any) => ({
            ...milestone,
            checklist: milestone.checklist.map((item: any) => {
              if (orderMap.hasOwnProperty(item.id)) {
                return { ...item, order_index: orderMap[item.id] };
              }
              return item;
            })
          }))
        }));
      });

      // Return a context object with the snapshotted value
      return { previousData };
    },
    onError: (err, orderUpdates, context) => {
      // If the mutation fails, use the context returned from onMutate to roll back
      queryClient.setQueryData(['gq', 'project-tree'], context?.previousData);
      toast({ 
        title: 'Failed to update checklist order', 
        description: err.message,
        variant: 'destructive' 
      });
    },
    onSettled: () => {
      // Always refetch after error or success to sync with server
      queryClient.invalidateQueries({ queryKey: ['gq'] });
    }
  });
}