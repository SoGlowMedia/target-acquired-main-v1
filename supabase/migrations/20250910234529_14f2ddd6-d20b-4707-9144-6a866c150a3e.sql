-- Enable RLS on the v_concept_mastery view
ALTER TABLE public.v_concept_mastery ENABLE ROW LEVEL SECURITY;

-- Create RLS policy to ensure users can only access their own concept mastery data
CREATE POLICY "Users can view their own concept mastery data" 
ON public.v_concept_mastery 
FOR SELECT 
USING (auth.uid() = user_id);

-- Add comment for documentation
COMMENT ON POLICY "Users can view their own concept mastery data" ON public.v_concept_mastery 
IS 'Ensures users can only access their own learning analytics and performance metrics';