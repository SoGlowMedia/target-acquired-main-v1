-- Add RLS policy to allow users to view their own subscription status safely
-- This policy only allows users to see their own records
-- Sensitive fields are already encrypted and plaintext versions are nullified
CREATE POLICY "Users can view own subscription status safely" 
ON public.subscribers 
FOR SELECT 
USING (user_id = auth.uid());