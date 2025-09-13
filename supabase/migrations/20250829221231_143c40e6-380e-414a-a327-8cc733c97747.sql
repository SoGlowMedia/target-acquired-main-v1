-- Remove extensions from public schema and install in proper schemas
DROP EXTENSION IF EXISTS pg_cron;
DROP EXTENSION IF EXISTS pg_net;

-- Install extensions in proper schemas
CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

-- Schedule daily priority update function to run at 2 AM UTC every day
-- Use the extensions schema for cron
SELECT extensions.cron.schedule(
  'update-task-priorities-daily',
  '0 2 * * *', -- At 2:00 AM every day
  $$
  SELECT
    extensions.net.http_post(
        url:='https://feahugamyuccmcrdrzgq.supabase.co/functions/v1/update-task-priorities',
        headers:='{"Content-Type": "application/json", "Authorization": "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZlYWh1Z2FteXVjY21jcmRyemdxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTU3MTgzNjIsImV4cCI6MjA3MTI5NDM2Mn0._QuCoUb41l-EjD8xgmCLyl3zfF9BNG2yohzpwDxVR18"}'::jsonb,
        body:='{"source": "cron", "timestamp": "' || now() || '"}'::jsonb
    ) as request_id;
  $$
);