-- Fix performance issues: Add indexes for foreign keys and remove unused index

-- Remove unused index from recent audit logs table
DROP INDEX IF EXISTS idx_workspace_invite_logs_user_workspace_time;

-- Add indexes for unindexed foreign keys to improve query performance

-- Focus sessions table foreign key indexes
CREATE INDEX IF NOT EXISTS idx_focus_sessions_checklist_item_id ON public.focus_sessions (checklist_item_id);
CREATE INDEX IF NOT EXISTS idx_focus_sessions_milestone_id ON public.focus_sessions (milestone_id);
CREATE INDEX IF NOT EXISTS idx_focus_sessions_user_id ON public.focus_sessions (user_id);

-- Projects table foreign key index
CREATE INDEX IF NOT EXISTS idx_projects_owner_id ON public.projects (owner_id);

-- Workspace invites table foreign key indexes
CREATE INDEX IF NOT EXISTS idx_workspace_invites_used_by ON public.workspace_invites (used_by);
CREATE INDEX IF NOT EXISTS idx_workspace_invites_workspace_id ON public.workspace_invites (workspace_id);

-- Workspace members table foreign key index
CREATE INDEX IF NOT EXISTS idx_workspace_members_user_id ON public.workspace_members (user_id);

-- Add composite indexes for commonly queried combinations
CREATE INDEX IF NOT EXISTS idx_focus_sessions_user_started_at ON public.focus_sessions (user_id, started_at);
CREATE INDEX IF NOT EXISTS idx_workspace_members_workspace_user ON public.workspace_members (workspace_id, user_id);
CREATE INDEX IF NOT EXISTS idx_workspace_invites_token_status ON public.workspace_invites (token, status);
CREATE INDEX IF NOT EXISTS idx_projects_workspace_owner ON public.projects (workspace_id, owner_id);

-- Add index for audit logs that will actually be used by the security functions
CREATE INDEX IF NOT EXISTS idx_workspace_invite_logs_user_workspace_accessed ON public.workspace_invite_access_logs (user_id, workspace_id, accessed_at DESC);