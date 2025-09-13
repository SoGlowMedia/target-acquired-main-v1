-- Fix security warning: Add RLS to materialized view

-- Enable RLS on the materialized view
ALTER MATERIALIZED VIEW daily_focus_aggregates ENABLE ROW LEVEL SECURITY;

-- Add policy so users can only see their own aggregated data
CREATE POLICY "Users can only view their own daily focus aggregates" 
ON daily_focus_aggregates 
FOR SELECT 
USING (auth.uid() = user_id);