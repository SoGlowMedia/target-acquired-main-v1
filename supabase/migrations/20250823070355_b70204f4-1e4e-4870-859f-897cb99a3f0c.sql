-- Remove materialized view to fix security warning
-- We'll recreate it in Phase 4 when actually needed

DROP MATERIALIZED VIEW IF EXISTS daily_focus_aggregates;

-- Remove the associated indexes as well
DROP INDEX IF EXISTS idx_daily_focus_aggregates_user_date;
DROP INDEX IF EXISTS idx_daily_focus_aggregates_user_kind_date;

-- Add comment about future implementation
-- COMMENT: daily_focus_aggregates materialized view will be recreated in Phase 4 when ready to use