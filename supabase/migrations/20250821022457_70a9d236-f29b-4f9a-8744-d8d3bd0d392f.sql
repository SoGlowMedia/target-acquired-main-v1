
-- 1) Subscribers table for tracking subscription status
CREATE TABLE IF NOT EXISTS public.subscribers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  email TEXT NOT NULL UNIQUE,
  stripe_customer_id TEXT,
  subscribed BOOLEAN NOT NULL DEFAULT false,
  subscription_tier TEXT,
  subscription_end TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2) Row Level Security
ALTER TABLE public.subscribers ENABLE ROW LEVEL SECURITY;

-- Users can view their own subscription info (via user_id or email)
CREATE POLICY IF NOT EXISTS "select_own_subscription" ON public.subscribers
FOR SELECT
TO authenticated
USING (user_id = auth.uid() OR email = auth.email());

-- Users can insert their own row (if needed); Edge functions with service role bypass RLS anyway
CREATE POLICY IF NOT EXISTS "insert_own_subscription" ON public.subscribers
FOR INSERT
TO authenticated
WITH CHECK (user_id = auth.uid());

-- Users can update their own rows (Edge functions using service role bypass RLS)
CREATE POLICY IF NOT EXISTS "update_own_subscription" ON public.subscribers
FOR UPDATE
TO authenticated
USING (user_id = auth.uid());

-- 3) Auto-update updated_at
DROP TRIGGER IF EXISTS set_timestamp_on_subscribers ON public.subscribers;
CREATE TRIGGER set_timestamp_on_subscribers
BEFORE UPDATE ON public.subscribers
FOR EACH ROW
EXECUTE PROCEDURE public.update_updated_at_column();
