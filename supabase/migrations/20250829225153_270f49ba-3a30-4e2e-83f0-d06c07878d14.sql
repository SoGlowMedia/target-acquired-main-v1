-- SECURITY FIX: Properly handle NOT NULL constraints
-- Step 1: Make email column nullable first

ALTER TABLE public.subscribers ALTER COLUMN email DROP NOT NULL;

-- Step 2: Now clear the plaintext sensitive data
UPDATE public.subscribers SET 
  email = NULL,
  stripe_customer_id = NULL
WHERE email IS NOT NULL OR stripe_customer_id IS NOT NULL;

-- Step 3: Drop the unique constraint on email since it will be NULL
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.table_constraints 
             WHERE constraint_name = 'subscribers_email_key' 
             AND table_name = 'subscribers') THEN
    ALTER TABLE public.subscribers DROP CONSTRAINT subscribers_email_key;
  END IF;
END $$;

-- Step 4: Create unique constraint on email_hash for lookups (this is auto-generated from email)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints 
                 WHERE constraint_name = 'subscribers_email_hash_unique' 
                 AND table_name = 'subscribers') THEN
    ALTER TABLE public.subscribers ADD CONSTRAINT subscribers_email_hash_unique UNIQUE (email_hash);
  END IF;
END $$;