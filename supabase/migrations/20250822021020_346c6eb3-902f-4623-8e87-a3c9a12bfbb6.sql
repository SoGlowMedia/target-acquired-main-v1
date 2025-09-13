-- Create storage bucket for AI planner attachments
INSERT INTO storage.buckets (id, name, public) VALUES ('ai-planner', 'ai-planner', false);

-- Create RLS policies for ai-planner bucket
CREATE POLICY "Users can upload their own planner files" 
ON storage.objects 
FOR INSERT 
WITH CHECK (bucket_id = 'ai-planner' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "Users can view their own planner files" 
ON storage.objects 
FOR SELECT 
USING (bucket_id = 'ai-planner' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "Users can delete their own planner files" 
ON storage.objects 
FOR DELETE 
USING (bucket_id = 'ai-planner' AND auth.uid()::text = (storage.foldername(name))[1]);