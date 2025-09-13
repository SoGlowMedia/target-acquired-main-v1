-- Remove unused indexes identified by Supabase performance advisor
-- These indexes have not been used and are candidates for removal

-- Projects table indexes
DROP INDEX IF EXISTS idx_projects_owner_id;
DROP INDEX IF EXISTS idx_projects_owner_workspace;

-- Checklist items table indexes  
DROP INDEX IF EXISTS idx_checklist_items_assignee_id;
DROP INDEX IF EXISTS idx_checklist_items_status;

-- Profiles table indexes
DROP INDEX IF EXISTS idx_profiles_user_id;

-- Focus sessions table indexes
DROP INDEX IF EXISTS idx_focus_sessions_user_started_at;
DROP INDEX IF EXISTS idx_focus_sessions_user_kind_ended_at;
DROP INDEX IF EXISTS idx_focus_sessions_user_project_started_at;
DROP INDEX IF EXISTS idx_focus_sessions_checklist_item_id;
DROP INDEX IF EXISTS idx_focus_sessions_user_id;
DROP INDEX IF EXISTS idx_focus_sessions_user_checklist;
DROP INDEX IF EXISTS idx_focus_sessions_milestone_id;

-- Calendar events table indexes
DROP INDEX IF EXISTS idx_calendar_events_user_id;
DROP INDEX IF EXISTS idx_calendar_events_user_start_time;

-- Integrations table indexes
DROP INDEX IF EXISTS idx_integrations_user_id;
DROP INDEX IF EXISTS idx_integrations_user_service;

-- Workspace members table indexes
DROP INDEX IF EXISTS idx_workspace_members_user_id;
DROP INDEX IF EXISTS idx_workspace_members_workspace_user_role;

-- Notifications table indexes
DROP INDEX IF EXISTS idx_notifications_user_id;
DROP INDEX IF EXISTS idx_notifications_user_id_created_at;

-- Workspace invites table indexes
DROP INDEX IF EXISTS idx_workspace_invites_token;
DROP INDEX IF EXISTS idx_workspace_invites_workspace_id;
DROP INDEX IF EXISTS idx_workspace_invites_expires_at;
DROP INDEX IF EXISTS idx_workspace_invites_used_by;