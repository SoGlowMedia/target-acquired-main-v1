-- Fix RLS issues with the subscriber_status_safe view
-- Since we can't directly add RLS to views, we need to ensure the underlying table policies are sufficient

-- Check if we can query the view policies
DO $$
DECLARE
    rec RECORD;
BEGIN
    -- The issue is that views don't support RLS policies directly
    -- Instead, let's modify the underlying table policies to be more restrictive
    -- and create a security definer function for safe access
    
    -- Drop the view and create a secure function instead
    DROP VIEW IF EXISTS public.subscriber_status_safe;
    
    -- Create a secure function that returns safe subscriber data
    CREATE OR REPLACE FUNCTION public.get_my_safe_subscription_status()
    RETURNS TABLE(
        user_id uuid,
        subscribed boolean,
        subscription_tier text,
        subscription_end timestamptz,
        is_trial boolean,
        trial_end_date timestamptz,
        admin_granted_access boolean,
        updated_at timestamptz,
        created_at timestamptz
    )
    LANGUAGE plpgsql
    SECURITY DEFINER
    SET search_path TO 'public'
    AS $function$
    BEGIN
        -- Security: Only return data for the current user
        IF auth.uid() IS NULL THEN
            RAISE EXCEPTION 'Authentication required';
        END IF;
        
        RETURN QUERY
        SELECT 
            s.user_id,
            s.subscribed,
            s.subscription_tier,
            s.subscription_end,
            s.is_trial,
            s.trial_end_date,
            s.admin_granted_access,
            s.updated_at,
            s.created_at
        FROM public.subscribers s
        WHERE s.user_id = auth.uid();
    END;
    $function$;
    
    -- Grant execute permission to authenticated users
    GRANT EXECUTE ON FUNCTION public.get_my_safe_subscription_status() TO authenticated;
    
    -- Add security comment
    COMMENT ON FUNCTION public.get_my_safe_subscription_status() IS 
    'Secure function to get current user subscription status without exposing sensitive data';
END $$;