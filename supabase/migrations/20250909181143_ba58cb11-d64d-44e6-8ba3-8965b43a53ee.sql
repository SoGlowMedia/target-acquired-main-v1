-- Add missing email_hash column to subscribers table
ALTER TABLE public.subscribers 
ADD COLUMN email_hash text;

-- Create index on email_hash for performance
CREATE INDEX IF NOT EXISTS idx_subscribers_email_hash ON public.subscribers(email_hash);

-- Backfill email_hash for existing records that have email_encrypted
UPDATE public.subscribers 
SET email_hash = public.hash_email(
  public.decrypt_sensitive_data(email_encrypted, user_id)
)
WHERE email_encrypted IS NOT NULL 
AND email_hash IS NULL;