-- Create storage bucket for note attachments
INSERT INTO storage.buckets (id, name, public) 
VALUES ('note-attachments', 'note-attachments', false);

-- Create table to track file attachments for notes
CREATE TABLE public.note_attachments (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  note_id uuid NOT NULL REFERENCES public.project_notes(id) ON DELETE CASCADE,
  file_name text NOT NULL,
  file_size bigint NOT NULL,
  file_type text NOT NULL,
  storage_path text NOT NULL,
  uploaded_by uuid NOT NULL DEFAULT auth.uid(),
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

-- Enable RLS on note_attachments table
ALTER TABLE public.note_attachments ENABLE ROW LEVEL SECURITY;

-- Create RLS policies for note_attachments
CREATE POLICY "Users can view attachments for their own notes"
ON public.note_attachments
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.project_notes pn
    WHERE pn.id = note_attachments.note_id 
    AND pn.user_id = auth.uid()
  )
);

CREATE POLICY "Users can create attachments for their own notes"
ON public.note_attachments
FOR INSERT
WITH CHECK (
  uploaded_by = auth.uid() AND
  EXISTS (
    SELECT 1 FROM public.project_notes pn
    WHERE pn.id = note_attachments.note_id 
    AND pn.user_id = auth.uid()
  )
);

CREATE POLICY "Users can delete attachments from their own notes"
ON public.note_attachments
FOR DELETE
USING (
  EXISTS (
    SELECT 1 FROM public.project_notes pn
    WHERE pn.id = note_attachments.note_id 
    AND pn.user_id = auth.uid()
  )
);

-- Create storage policies for note-attachments bucket
CREATE POLICY "Users can view their own note attachments"
ON storage.objects
FOR SELECT
USING (
  bucket_id = 'note-attachments' AND
  auth.uid()::text = (storage.foldername(name))[1]
);

CREATE POLICY "Users can upload their own note attachments"
ON storage.objects
FOR INSERT
WITH CHECK (
  bucket_id = 'note-attachments' AND
  auth.uid()::text = (storage.foldername(name))[1]
);

CREATE POLICY "Users can delete their own note attachments"
ON storage.objects
FOR DELETE
USING (
  bucket_id = 'note-attachments' AND
  auth.uid()::text = (storage.foldername(name))[1]
);

-- Create updated_at trigger for note_attachments
CREATE TRIGGER update_note_attachments_updated_at
BEFORE UPDATE ON public.note_attachments
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();