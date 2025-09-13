-- Create app admin role enum
CREATE TYPE public.app_admin_role AS ENUM ('owner', 'admin', 'privileged_member');

-- Add role column to admin_users table
ALTER TABLE public.admin_users 
ADD COLUMN role public.app_admin_role NOT NULL DEFAULT 'admin';