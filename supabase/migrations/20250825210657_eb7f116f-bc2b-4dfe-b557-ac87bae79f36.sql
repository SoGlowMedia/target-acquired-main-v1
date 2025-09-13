-- Fix security definer view issue by removing the problematic view
-- The integration_status table already exists and serves the same purpose

DROP VIEW IF EXISTS public.integration_status;