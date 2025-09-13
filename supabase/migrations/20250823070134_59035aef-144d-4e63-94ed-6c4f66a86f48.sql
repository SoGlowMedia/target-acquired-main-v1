-- Phase 1: High-Impact Performance Indexes and Materialized View Foundation

-- Focus Sessions Indexes (most critical for analytics)
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_focus_sessions_user_started_at 
ON focus_sessions (user_id, started_at DESC);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_focus_sessions_user_kind_ended_at 
ON focus_sessions (user_id, kind, ended_at) WHERE ended_at IS NOT NULL;

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_focus_sessions_user_project_started_at 
ON focus_sessions (user_id, project_id, started_at DESC);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_focus_sessions_checklist_item_id 
ON focus_sessions (checklist_item_id) WHERE checklist_item_id IS NOT NULL;

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_focus_sessions_started_at_date 
ON focus_sessions (user_id, date(started_at), kind) WHERE ended_at IS NOT NULL;

-- Checklist Items Indexes
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_checklist_items_milestone_id 
ON checklist_items (milestone_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_checklist_items_assignee_id 
ON checklist_items (assignee_id) WHERE assignee_id IS NOT NULL;

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_checklist_items_status 
ON checklist_items (status);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_checklist_items_milestone_status 
ON checklist_items (milestone_id, status);

-- Milestones Indexes  
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_milestones_project_id 
ON milestones (project_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_milestones_project_order 
ON milestones (project_id, order_index);

-- Projects Indexes
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_projects_owner_id 
ON projects (owner_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_projects_workspace_id 
ON projects (workspace_id) WHERE workspace_id IS NOT NULL;

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_projects_owner_workspace 
ON projects (owner_id, workspace_id);

-- Workspace Members Indexes (critical for RLS)
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_workspace_members_workspace_id 
ON workspace_members (workspace_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_workspace_members_user_id 
ON workspace_members (user_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_workspace_members_workspace_user_role 
ON workspace_members (workspace_id, user_id, role);

-- Profiles Indexes
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_profiles_user_id 
ON profiles (user_id);

-- Workspace Invites Indexes
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_workspace_invites_workspace_id 
ON workspace_invites (workspace_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_workspace_invites_token 
ON workspace_invites (token);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_workspace_invites_expires_at 
ON workspace_invites (expires_at) WHERE status = 'pending';

-- Integrations Indexes
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_integrations_user_id 
ON integrations (user_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_integrations_user_service 
ON integrations (user_id, service_name);

-- Google Tokens Indexes
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_google_tokens_user_id 
ON google_tokens (user_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_google_tokens_expiry_ts 
ON google_tokens (expiry_ts);

-- Calendar Events Indexes
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_calendar_events_user_id 
ON calendar_events (user_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_calendar_events_user_start_time 
ON calendar_events (user_id, start_time DESC);

-- Notifications Indexes  
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_notifications_user_id_created_at 
ON notifications (user_id, created_at DESC);

-- Create Materialized View for Daily Aggregates (foundation, not used yet)
CREATE MATERIALIZED VIEW IF NOT EXISTS daily_focus_aggregates AS
SELECT 
    user_id,
    date(started_at) as focus_date,
    kind,
    COUNT(*) as session_count,
    COALESCE(SUM(duration_minutes), 0) as total_minutes,
    COALESCE(AVG(duration_minutes), 0) as avg_minutes,
    MIN(started_at) as first_session,
    MAX(started_at) as last_session
FROM focus_sessions 
WHERE ended_at IS NOT NULL 
GROUP BY user_id, date(started_at), kind;

-- Index the materialized view
CREATE INDEX IF NOT EXISTS idx_daily_focus_aggregates_user_date 
ON daily_focus_aggregates (user_id, focus_date DESC);

CREATE INDEX IF NOT EXISTS idx_daily_focus_aggregates_user_kind_date 
ON daily_focus_aggregates (user_id, kind, focus_date DESC);

-- Comments for future reference
COMMENT ON MATERIALIZED VIEW daily_focus_aggregates IS 'Daily aggregated focus session data for analytics performance. Created in Phase 1 but not yet used by app queries.';
COMMENT ON INDEX idx_focus_sessions_user_started_at IS 'Critical for user session timeline queries and analytics date filtering';
COMMENT ON INDEX idx_workspace_members_workspace_user_role IS 'Essential for RLS policy performance on workspace access checks';