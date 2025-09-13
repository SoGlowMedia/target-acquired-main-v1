-- Add role column to admin_users table (if not exists)
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name='admin_users' AND column_name='role') THEN
        ALTER TABLE public.admin_users 
        ADD COLUMN role public.app_admin_role NOT NULL DEFAULT 'admin';
    END IF;
END $$;