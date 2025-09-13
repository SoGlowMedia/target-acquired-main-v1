-- Add comprehensive audit logging for subscription security

-- Create audit logging table for sensitive operations
CREATE TABLE IF NOT EXISTS public.subscription_audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid,
  action text NOT NULL,
  table_name text NOT NULL DEFAULT 'subscribers',
  record_id uuid,
  old_values jsonb,
  new_values jsonb,
  performed_by uuid,
  performed_at timestamptz DEFAULT now(),
  ip_address inet,
  user_agent text
);

-- Enable RLS on audit log
ALTER TABLE public.subscription_audit_log ENABLE ROW LEVEL SECURITY;

-- Only service role can view audit logs (for security monitoring)
CREATE POLICY "service_role_can_view_audit_logs" ON public.subscription_audit_log
FOR SELECT
TO service_role
USING (true);

-- Only service role can insert audit logs
CREATE POLICY "service_role_can_insert_audit_logs" ON public.subscription_audit_log
FOR INSERT
TO service_role
WITH CHECK (true);

-- Create audit trigger for subscription changes
CREATE OR REPLACE FUNCTION public.audit_subscription_changes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  user_role text;
  performer_id uuid;
BEGIN
  user_role := coalesce(
    current_setting('request.jwt.claims', true)::json->>'role',
    'authenticated'
  );
  
  performer_id := auth.uid();
  
  -- Log the change
  INSERT INTO public.subscription_audit_log (
    user_id,
    action,
    record_id,
    old_values,
    new_values,
    performed_by,
    performed_at
  ) VALUES (
    COALESCE(NEW.user_id, OLD.user_id),
    TG_OP,
    COALESCE(NEW.id, OLD.id),
    CASE WHEN TG_OP = 'DELETE' THEN to_jsonb(OLD) ELSE NULL END,
    CASE WHEN TG_OP = 'INSERT' OR TG_OP = 'UPDATE' THEN to_jsonb(NEW) ELSE NULL END,
    performer_id,
    now()
  );
  
  RETURN COALESCE(NEW, OLD);
END;
$$;

-- Drop trigger if exists and recreate
DROP TRIGGER IF EXISTS audit_subscription_changes_trigger ON public.subscribers;
CREATE TRIGGER audit_subscription_changes_trigger
  AFTER INSERT OR UPDATE OR DELETE ON public.subscribers
  FOR EACH ROW
  EXECUTE FUNCTION public.audit_subscription_changes();