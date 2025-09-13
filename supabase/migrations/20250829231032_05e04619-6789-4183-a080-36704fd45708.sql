-- Comprehensive fix for extensions in public schema
-- Create extensions schema
CREATE SCHEMA IF NOT EXISTS extensions;

-- Move all extensions from public schema to extensions schema
DO $$
DECLARE
    ext_name text;
BEGIN
    -- Loop through all extensions in public schema
    FOR ext_name IN 
        SELECT extname 
        FROM pg_extension e
        JOIN pg_namespace n ON e.extnamespace = n.oid
        WHERE n.nspname = 'public'
    LOOP
        BEGIN
            -- Move extension to extensions schema
            EXECUTE format('ALTER EXTENSION %I SET SCHEMA extensions', ext_name);
            RAISE NOTICE 'Moved extension % from public to extensions schema', ext_name;
        EXCEPTION WHEN OTHERS THEN
            -- Log but continue with other extensions
            RAISE NOTICE 'Could not move extension %: %', ext_name, SQLERRM;
        END;
    END LOOP;
END $$;

-- Ensure pgcrypto is in extensions schema
CREATE EXTENSION IF NOT EXISTS pgcrypto SCHEMA extensions;

-- Grant usage on extensions schema to authenticated users
GRANT USAGE ON SCHEMA extensions TO authenticated;
GRANT USAGE ON SCHEMA extensions TO anon;