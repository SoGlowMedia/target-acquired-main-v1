import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useGuardedQuery } from '@/lib/guardedQuery';
import { useToast } from '@/hooks/use-toast';
import { useMutation, useQueryClient } from '@tanstack/react-query';

export interface ProjectNote {
  id: string;
  user_id: string;
  project_id: string | null;
  milestone_id: string | null;
  checklist_item_id: string | null;
  title: string;
  content: string | null;
  tags: string[];
  links?: string[];
  created_at: string;
  updated_at: string;
  // Joined data
  project_title?: string;
  milestone_title?: string;
  checklist_item_title?: string;
}

export function useProjectNotes() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  // Fetch notes with related project data using two-phase approach
  const { data: notes = [], loading, error, refetch } = useGuardedQuery(
    async () => {
      console.log('Fetching project notes...');
      
      // Phase 1: Fetch notes without joins
      const { data: notesData, error: notesError } = await supabase
        .from('project_notes')
        .select('*')
        .order('created_at', { ascending: false });

      if (notesError) {
        console.error('Error fetching notes:', notesError);
        throw notesError;
      }

      console.log('Fetched notes:', notesData?.length || 0);

      if (!notesData || notesData.length === 0) {
        return [];
      }

      // Phase 2: Fetch related titles separately
      const enrichedNotes: ProjectNote[] = [];

      for (const note of notesData) {
        const enrichedNote: ProjectNote = {
          ...note,
          project_title: undefined,
          milestone_title: undefined,
          checklist_item_title: undefined
        };

        // Fetch project title if project_id exists
        if (note.project_id) {
          try {
            const { data: projectData } = await supabase
              .from('projects')
              .select('title')
              .eq('id', note.project_id)
              .single();
            
            if (projectData) {
              enrichedNote.project_title = projectData.title;
            }
          } catch (error) {
            console.warn('Could not fetch project title for:', note.project_id, error);
          }
        }

        // Fetch milestone title if milestone_id exists
        if (note.milestone_id) {
          try {
            const { data: milestoneData } = await supabase
              .from('milestones')
              .select('title')
              .eq('id', note.milestone_id)
              .single();
            
            if (milestoneData) {
              enrichedNote.milestone_title = milestoneData.title;
            }
          } catch (error) {
            console.warn('Could not fetch milestone title for:', note.milestone_id, error);
          }
        }

        // Fetch checklist item title if checklist_item_id exists
        if (note.checklist_item_id) {
          try {
            const { data: checklistData } = await supabase
              .from('checklist_items')
              .select('title')
              .eq('id', note.checklist_item_id)
              .single();
            
            if (checklistData) {
              enrichedNote.checklist_item_title = checklistData.title;
            }
          } catch (error) {
            console.warn('Could not fetch checklist item title for:', note.checklist_item_id, error);
          }
        }

        enrichedNotes.push(enrichedNote);
      }

      console.log('Enriched notes with titles:', enrichedNotes.length);
      return enrichedNotes;
    },
    { deps: ['project-notes'] }
  );

  // Create note mutation
  const createNoteMutation = useMutation({
    mutationFn: async ({
      title,
      content,
      projectId,
      milestoneId,
      checklistItemId,
      tags = [],
      links = []
    }: {
      title: string;
      content?: string;
      projectId?: string;
      milestoneId?: string;
      checklistItemId?: string;
      tags?: string[];
      links?: string[];
    }) => {
      const { data, error } = await supabase
        .from('project_notes')
        .insert({
          title,
          content,
          project_id: projectId || null,
          milestone_id: milestoneId || null,
          checklist_item_id: checklistItemId || null,
          tags,
          links: links || [],
          user_id: (await supabase.auth.getUser()).data.user?.id
        })
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['gq', 'project-notes'] });
      toast({ title: 'Note created successfully' });
    },
    onError: (error: any) => {
      toast({
        title: 'Failed to create note',
        description: error.message,
        variant: 'destructive'
      });
    }
  });

  // Update note mutation
  const updateNoteMutation = useMutation({
    mutationFn: async ({
      id,
      updates
    }: {
      id: string;
      updates: Partial<Pick<ProjectNote, 'title' | 'content' | 'tags' | 'links'>>;
    }) => {
      const { data, error } = await supabase
        .from('project_notes')
        .update(updates)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['gq', 'project-notes'] });
      toast({ title: 'Note updated successfully' });
    },
    onError: (error: any) => {
      toast({
        title: 'Failed to update note',
        description: error.message,
        variant: 'destructive'
      });
    }
  });

  // Delete note mutation
  const deleteNoteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('project_notes')
        .delete()
        .eq('id', id);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['gq', 'project-notes'] });
      toast({ title: 'Note deleted successfully' });
    },
    onError: (error: any) => {
      toast({
        title: 'Failed to delete note',
        description: error.message,
        variant: 'destructive'
      });
    }
  });

  // Helper function to check if notes exist for specific entities
  const hasNotesFor = (filters: { projectId?: string; milestoneId?: string; checklistItemId?: string }) => {
    return notes.some(note => {
      if (filters.checklistItemId) {
        return note.checklist_item_id === filters.checklistItemId;
      }
      if (filters.milestoneId) {
        return note.milestone_id === filters.milestoneId;
      }
      if (filters.projectId) {
        return note.project_id === filters.projectId;
      }
      return false;
    });
  };

  const getNotesCount = (filters: { projectId?: string; milestoneId?: string; checklistItemId?: string }) => {
    return notes.filter(note => {
      if (filters.checklistItemId) {
        return note.checklist_item_id === filters.checklistItemId;
      }
      if (filters.milestoneId) {
        return note.milestone_id === filters.milestoneId;
      }
      if (filters.projectId) {
        return note.project_id === filters.projectId;
      }
      return false;
    }).length;
  };

  return {
    notes,
    loading,
    error,
    refetch,
    createNote: createNoteMutation.mutate,
    updateNote: updateNoteMutation.mutate,
    deleteNote: deleteNoteMutation.mutate,
    isLoading: createNoteMutation.isPending || updateNoteMutation.isPending || deleteNoteMutation.isPending,
    hasNotesFor,
    getNotesCount
  };
}