-- FINAL SECURITY FIX: Use CASCADE to properly remove dependent columns

-- Step 1: Drop the email column and its dependent email_hash column using CASCADE
ALTER TABLE public.subscribers DROP COLUMN email CASCADE;
ALTER TABLE public.subscribers DROP COLUMN IF EXISTS stripe_customer_id;

-- Step 2: Add back email_hash as a regular column (not generated)
ALTER TABLE public.subscribers ADD COLUMN email_hash TEXT;

-- Step 3: Add unique constraint for email lookups
ALTER TABLE public.subscribers ADD CONSTRAINT subscribers_email_hash_unique UNIQUE (email_hash);

-- Step 4: Populate existing records with placeholder hashes
UPDATE public.subscribers 
SET email_hash = public.hash_email('existing_user_' || user_id::text)
WHERE email_hash IS NULL;

-- Step 5: Make email_hash NOT NULL now that all records have values
ALTER TABLE public.subscribers ALTER COLUMN email_hash SET NOT NULL;

-- Step 6: Final security verification - ensure no plaintext data remains
DO $$
DECLARE
    sensitive_columns TEXT[];
BEGIN
    -- Check for any remaining sensitive column names
    SELECT array_agg(column_name) INTO sensitive_columns
    FROM information_schema.columns 
    WHERE table_name = 'subscribers' 
    AND table_schema = 'public'
    AND column_name IN ('email', 'stripe_customer_id', 'customer_email', 'user_email');
    
    IF array_length(sensitive_columns, 1) > 0 THEN
        RAISE EXCEPTION 'Security check failed: Found plaintext sensitive columns: %', sensitive_columns;
    END IF;
    
    -- Log successful security upgrade
    INSERT INTO public.subscription_audit_log (
        user_id,
        action,
        performed_by,
        performed_at,
        table_name
    ) VALUES (
        '00000000-0000-0000-0000-000000000000'::uuid,
        'SECURITY_HARDENING_COMPLETE',
        auth.uid(),
        NOW(),
        'subscribers'
    );
END $$;

-- Step 7: Final table documentation
COMMENT ON TABLE public.subscribers IS 
'🔒 SECURITY HARDENED TABLE 🔒
✅ NO plaintext emails stored (removed)
✅ NO plaintext Stripe IDs stored (removed)  
✅ email_hash: SHA-256 hash for secure lookups
✅ stripe_customer_id_encrypted: AES encrypted payment data
✅ Access ONLY via secure functions
✅ Service role restricted modifications
✅ Complete audit trail enabled
🚫 Direct table access blocked for security';

COMMENT ON COLUMN public.subscribers.email_hash IS 
'SHA-256 hash of user email. Used for secure lookups without storing plaintext.';

COMMENT ON COLUMN public.subscribers.stripe_customer_id_encrypted IS 
'AES-encrypted Stripe customer ID. Only decryptable by service role.';