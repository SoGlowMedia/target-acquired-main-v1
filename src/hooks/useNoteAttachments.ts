import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';

export interface NoteAttachment {
  id: string;
  note_id: string;
  file_name: string;
  file_size: number;
  file_type: string;
  storage_path: string;
  uploaded_by: string;
  created_at: string;
  updated_at: string;
}

interface FileWithPreview extends File {
  id: string;
  preview?: string;
}

export const useNoteAttachments = (noteId?: string) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [uploadProgress, setUploadProgress] = useState<{ [key: string]: number }>({});

  // Fetch attachments for a specific note
  const { data: attachments = [], isLoading } = useQuery({
    queryKey: ['note-attachments', noteId],
    queryFn: async () => {
      if (!noteId) return [];
      
      const { data, error } = await supabase
        .from('note_attachments')
        .select('*')
        .eq('note_id', noteId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      return data as NoteAttachment[];
    },
    enabled: !!noteId,
  });

  // Upload files
  const uploadFiles = useMutation({
    mutationFn: async ({ noteId: targetNoteId, files }: { noteId: string; files: FileWithPreview[] }) => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('User not authenticated');

      const uploadPromises = files.map(async (file) => {
        // Create unique file path: userId/noteId/timestamp-filename
        const timestamp = Date.now();
        const fileName = `${timestamp}-${file.name}`;
        const filePath = `${user.id}/${targetNoteId}/${fileName}`;

        // Update progress
        setUploadProgress(prev => ({ ...prev, [file.id]: 0 }));

        try {
          // Upload file to storage
          const { data: uploadData, error: uploadError } = await supabase.storage
            .from('note-attachments')
            .upload(filePath, file, {
              cacheControl: '3600',
              upsert: false,
            });

          if (uploadError) throw uploadError;

          // Update progress
          setUploadProgress(prev => ({ ...prev, [file.id]: 50 }));

          // Create attachment record in database
          const { data: attachmentData, error: dbError } = await supabase
            .from('note_attachments')
            .insert({
              note_id: targetNoteId,
              file_name: file.name,
              file_size: file.size,
              file_type: file.type,
              storage_path: filePath,
              uploaded_by: user.id,
            })
            .select()
            .single();

          if (dbError) {
            // Clean up uploaded file if database insert fails
            await supabase.storage.from('note-attachments').remove([filePath]);
            throw dbError;
          }

          // Update progress to 100%
          setUploadProgress(prev => ({ ...prev, [file.id]: 100 }));

          return attachmentData;
        } catch (error) {
          // Remove from progress on error
          setUploadProgress(prev => {
            const newProgress = { ...prev };
            delete newProgress[file.id];
            return newProgress;
          });
          throw error;
        }
      });

      const results = await Promise.all(uploadPromises);
      
      // Clear progress after successful upload
      setTimeout(() => {
        setUploadProgress({});
      }, 1000);

      return results;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['note-attachments'] });
      toast({
        title: "Files uploaded",
        description: "Your files have been attached to the note successfully.",
      });
    },
    onError: (error: Error) => {
      console.error('Upload error:', error);
      toast({
        title: "Upload failed",
        description: error.message || "Failed to upload files. Please try again.",
        variant: "destructive",
      });
      setUploadProgress({});
    },
  });

  // Delete attachment
  const deleteAttachment = useMutation({
    mutationFn: async (attachmentId: string) => {
      // First get the attachment to find the storage path
      const { data: attachment, error: fetchError } = await supabase
        .from('note_attachments')
        .select('storage_path')
        .eq('id', attachmentId)
        .single();

      if (fetchError) throw fetchError;

      // Delete from database first
      const { error: dbError } = await supabase
        .from('note_attachments')
        .delete()
        .eq('id', attachmentId);

      if (dbError) throw dbError;

      // Delete from storage
      const { error: storageError } = await supabase.storage
        .from('note-attachments')
        .remove([attachment.storage_path]);

      if (storageError) {
        console.error('Storage deletion error:', storageError);
        // Don't throw here as the database record is already deleted
      }

      return attachmentId;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['note-attachments'] });
      toast({
        title: "File deleted",
        description: "The attachment has been removed from the note.",
      });
    },
    onError: (error: Error) => {
      console.error('Delete error:', error);
      toast({
        title: "Delete failed",
        description: error.message || "Failed to delete attachment. Please try again.",
        variant: "destructive",
      });
    },
  });

  // Get download URL for an attachment
  const getDownloadUrl = async (storagePath: string): Promise<string> => {
    const { data, error } = await supabase.storage
      .from('note-attachments')
      .createSignedUrl(storagePath, 3600); // 1 hour expiry

    if (error) throw error;
    
    return data.signedUrl;
  };

  return {
    attachments,
    isLoading,
    uploadFiles: uploadFiles.mutate,
    isUploading: uploadFiles.isPending,
    deleteAttachment: deleteAttachment.mutate,
    isDeleting: deleteAttachment.isPending,
    uploadProgress,
    getDownloadUrl,
  };
};