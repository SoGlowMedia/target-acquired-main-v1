-- Create subscribers table with trial support
CREATE TABLE IF NOT EXISTS public.subscribers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  stripe_customer_id TEXT,
  subscribed BOOLEAN NOT NULL DEFAULT false,
  subscription_tier TEXT,
  subscription_end TIMESTAMPTZ,
  trial_start_date TIMESTAMPTZ,
  trial_end_date TIMESTAMPTZ,
  is_trial BOOLEAN DEFAULT false,
  admin_granted_access BOOLEAN DEFAULT false,
  admin_granted_by UUID REFERENCES auth.users(id),
  admin_granted_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enable Row Level Security
ALTER TABLE public.subscribers ENABLE ROW LEVEL SECURITY;

-- Create policy for users to view their own subscription info
CREATE POLICY "select_own_subscription" ON public.subscribers
FOR SELECT
USING (user_id = auth.uid() OR email = auth.email());

-- Create policy for edge functions to update subscription info
CREATE POLICY "update_own_subscription" ON public.subscribers
FOR UPDATE
USING (true);

-- Create policy for edge functions to insert subscription info
CREATE POLICY "insert_subscription" ON public.subscribers
FOR INSERT
WITH CHECK (true);

-- Create function to check if user should get free trial
CREATE OR REPLACE FUNCTION public.should_get_free_trial(p_user_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  -- Check if user already had a trial or subscription
  RETURN NOT EXISTS (
    SELECT 1 FROM public.subscribers 
    WHERE user_id = p_user_id 
    AND (is_trial = true OR subscribed = true OR admin_granted_access = true)
  );
END;
$$;

-- Create function to grant free trial
CREATE OR REPLACE FUNCTION public.grant_free_trial(p_user_id UUID, p_email TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  trial_start TIMESTAMPTZ := NOW();
  trial_end TIMESTAMPTZ := NOW() + INTERVAL '7 days';
BEGIN
  -- Only grant trial if user hasn't had one before
  IF public.should_get_free_trial(p_user_id) THEN
    INSERT INTO public.subscribers (
      user_id,
      email,
      subscribed,
      is_trial,
      trial_start_date,
      trial_end_date,
      subscription_tier,
      subscription_end,
      updated_at
    ) VALUES (
      p_user_id,
      p_email,
      false, -- Not actually subscribed
      true,
      trial_start,
      trial_end,
      'Trial',
      trial_end,
      NOW()
    )
    ON CONFLICT (email) DO UPDATE SET
      is_trial = true,
      trial_start_date = trial_start,
      trial_end_date = trial_end,
      subscription_tier = 'Trial',
      subscription_end = trial_end,
      updated_at = NOW();
    
    RETURN true;
  END IF;
  
  RETURN false;
END;
$$;

-- Create function for admins to grant free access
CREATE OR REPLACE FUNCTION public.admin_grant_free_access(p_target_user_id UUID, p_target_email TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  admin_user_id UUID;
BEGIN
  admin_user_id := auth.uid();
  
  -- Check if caller is admin (you can modify this logic as needed)
  -- For now, we'll check if they're the app creator - you'll need to set this up
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles 
    WHERE user_id = admin_user_id 
    AND (full_name = 'App Creator' OR username = 'admin') -- Adjust as needed
  ) THEN
    RAISE EXCEPTION 'Only administrators can grant free access';
  END IF;
  
  -- Grant free access
  INSERT INTO public.subscribers (
    user_id,
    email,
    subscribed,
    is_trial,
    admin_granted_access,
    admin_granted_by,
    admin_granted_at,
    subscription_tier,
    updated_at
  ) VALUES (
    p_target_user_id,
    p_target_email,
    false,
    false,
    true,
    admin_user_id,
    NOW(),
    'Admin Grant',
    NOW()
  )
  ON CONFLICT (email) DO UPDATE SET
    admin_granted_access = true,
    admin_granted_by = admin_user_id,
    admin_granted_at = NOW(),
    subscription_tier = 'Admin Grant',
    updated_at = NOW();
  
  RETURN true;
END;
$$;

-- Function to check if user has active access (trial, subscription, or admin grant)
CREATE OR REPLACE FUNCTION public.has_active_access(p_user_id UUID)
RETURNS TABLE(
  has_access BOOLEAN,
  access_type TEXT,
  expires_at TIMESTAMPTZ,
  is_trial BOOLEAN,
  trial_expired BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  subscriber_record RECORD;
BEGIN
  SELECT * INTO subscriber_record
  FROM public.subscribers 
  WHERE user_id = p_user_id;
  
  IF subscriber_record IS NULL THEN
    -- No record found, should get free trial
    RETURN QUERY SELECT false, 'none'::TEXT, NULL::TIMESTAMPTZ, false, false;
    RETURN;
  END IF;
  
  -- Check admin granted access first
  IF subscriber_record.admin_granted_access = true THEN
    RETURN QUERY SELECT true, 'admin_grant'::TEXT, NULL::TIMESTAMPTZ, false, false;
    RETURN;
  END IF;
  
  -- Check active subscription
  IF subscriber_record.subscribed = true AND 
     (subscriber_record.subscription_end IS NULL OR subscriber_record.subscription_end > NOW()) THEN
    RETURN QUERY SELECT true, 'subscription'::TEXT, subscriber_record.subscription_end, false, false;
    RETURN;
  END IF;
  
  -- Check trial
  IF subscriber_record.is_trial = true THEN
    IF subscriber_record.trial_end_date > NOW() THEN
      RETURN QUERY SELECT true, 'trial'::TEXT, subscriber_record.trial_end_date, true, false;
      RETURN;
    ELSE
      RETURN QUERY SELECT false, 'trial_expired'::TEXT, subscriber_record.trial_end_date, true, true;
      RETURN;
    END IF;
  END IF;
  
  -- No active access
  RETURN QUERY SELECT false, 'none'::TEXT, NULL::TIMESTAMPTZ, false, false;
END;
$$;