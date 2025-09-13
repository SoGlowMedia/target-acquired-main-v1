-- Enable pg_cron extension for scheduled functions
CREATE EXTENSION IF NOT EXISTS pg_cron;

-- Enable pg_net extension for HTTP requests
CREATE EXTENSION IF NOT EXISTS pg_net;

-- Schedule daily priority update function to run at 2 AM UTC every day
SELECT cron.schedule(
  'update-task-priorities-daily',
  '0 2 * * *', -- At 2:00 AM every day
  $$
  SELECT
    net.http_post(
        url:='https://feahugamyuccmcrdrzgq.supabase.co/functions/v1/update-task-priorities',
        headers:='{"Content-Type": "application/json", "Authorization": "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZlYWh1Z2FteXVjY21jcmRyemdxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTU3MTgzNjIsImV4cCI6MjA3MTI5NDM2Mn0._QuCoUb41l-EjD8xgmCLyl3zfF9BNG2yohzpwDxVR18"}'::jsonb,
        body:='{"source": "cron", "timestamp": "' || now() || '"}'::jsonb
    ) as request_id;
  $$
);