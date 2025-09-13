-- Update ai-planner bucket to be public for AI access
UPDATE storage.buckets 
SET public = true 
WHERE id = 'ai-planner';