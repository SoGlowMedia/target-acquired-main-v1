-- Performance optimization migration to resolve Supabase advisor warnings

-- 1. Fix Auth RLS Initialization Plan warnings by using (SELECT auth.uid())

-- Profiles table policies
DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;
CREATE POLICY "Users can update their own profile" ON public.profiles
FOR UPDATE USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can insert their own profile" ON public.profiles;
CREATE POLICY "Users can insert their own profile" ON public.profiles
FOR INSERT WITH CHECK ((SELECT auth.uid()) = user_id);

-- Consolidate profiles SELECT policies to resolve multiple permissive policies warning
DROP POLICY IF EXISTS "Users can view their own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can view basic info of other profiles" ON public.profiles;
DROP POLICY IF EXISTS "Workspace members can view each other profiles" ON public.profiles;

CREATE POLICY "Users can view profiles" ON public.profiles
FOR SELECT USING (
  -- Own profile
  (SELECT auth.uid()) = user_id OR 
  -- Workspace comembers
  are_workspace_comembers((SELECT auth.uid()), user_id) OR
  -- Basic public info (non-email usernames only)
  ((SELECT auth.uid()) IS NOT NULL AND (SELECT auth.uid()) <> user_id AND username IS NOT NULL AND username !~~ '%@%'::text)
);

-- Integrations table policies
DROP POLICY IF EXISTS "Users can view their own integrations" ON public.integrations;
CREATE POLICY "Users can view their own integrations" ON public.integrations
FOR SELECT USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can create their own integrations" ON public.integrations;
CREATE POLICY "Users can create their own integrations" ON public.integrations
FOR INSERT WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can update their own integrations" ON public.integrations;
CREATE POLICY "Users can update their own integrations" ON public.integrations
FOR UPDATE USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can delete their own integrations" ON public.integrations;
CREATE POLICY "Users can delete their own integrations" ON public.integrations
FOR DELETE USING ((SELECT auth.uid()) = user_id);

-- Calendar events table policies
DROP POLICY IF EXISTS "Users can view their own calendar events" ON public.calendar_events;
CREATE POLICY "Users can view their own calendar events" ON public.calendar_events
FOR SELECT USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can create their own calendar events" ON public.calendar_events;
CREATE POLICY "Users can create their own calendar events" ON public.calendar_events
FOR INSERT WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can update their own calendar events" ON public.calendar_events;
CREATE POLICY "Users can update their own calendar events" ON public.calendar_events
FOR UPDATE USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can delete their own calendar events" ON public.calendar_events;
CREATE POLICY "Users can delete their own calendar events" ON public.calendar_events
FOR DELETE USING ((SELECT auth.uid()) = user_id);

-- Workspaces table policies
DROP POLICY IF EXISTS "Authenticated users can create workspaces" ON public.workspaces;
CREATE POLICY "Authenticated users can create workspaces" ON public.workspaces
FOR INSERT WITH CHECK (((SELECT auth.uid()) IS NOT NULL) AND (owner_id = (SELECT auth.uid())));

-- Notifications table policies
DROP POLICY IF EXISTS "Users can create their own notifications" ON public.notifications;
CREATE POLICY "Users can create their own notifications" ON public.notifications
FOR INSERT WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Users can view their own notifications" ON public.notifications;
CREATE POLICY "Users can view their own notifications" ON public.notifications
FOR SELECT USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Users can update their own notifications" ON public.notifications;
CREATE POLICY "Users can update their own notifications" ON public.notifications
FOR UPDATE USING (user_id = (SELECT auth.uid()));

-- Projects table policies  
DROP POLICY IF EXISTS "Users can view personal and workspace projects" ON public.projects;
CREATE POLICY "Users can view personal and workspace projects" ON public.projects
FOR SELECT USING (((workspace_id IS NULL) AND (owner_id = (SELECT auth.uid()))) OR ((workspace_id IS NOT NULL) AND (EXISTS ( SELECT 1
   FROM workspace_members wm
  WHERE ((wm.workspace_id = projects.workspace_id) AND (wm.user_id = (SELECT auth.uid())))))));

DROP POLICY IF EXISTS "Users can create personal and workspace projects" ON public.projects;
CREATE POLICY "Users can create personal and workspace projects" ON public.projects
FOR INSERT WITH CHECK (((workspace_id IS NULL) AND (owner_id = (SELECT auth.uid()))) OR ((workspace_id IS NOT NULL) AND (EXISTS ( SELECT 1
   FROM workspace_members wm
  WHERE ((wm.workspace_id = projects.workspace_id) AND (wm.user_id = (SELECT auth.uid())) AND (wm.role = ANY (ARRAY['owner'::text, 'admin'::text, 'editor'::text])))))));

DROP POLICY IF EXISTS "Users can update personal and workspace projects" ON public.projects;
CREATE POLICY "Users can update personal and workspace projects" ON public.projects
FOR UPDATE USING (((workspace_id IS NULL) AND (owner_id = (SELECT auth.uid()))) OR ((workspace_id IS NOT NULL) AND (EXISTS ( SELECT 1
   FROM workspace_members wm
  WHERE ((wm.workspace_id = projects.workspace_id) AND (wm.user_id = (SELECT auth.uid())) AND (wm.role = ANY (ARRAY['owner'::text, 'admin'::text, 'editor'::text])))))));

DROP POLICY IF EXISTS "Users can delete personal and workspace projects" ON public.projects;
CREATE POLICY "Users can delete personal and workspace projects" ON public.projects
FOR DELETE USING (((workspace_id IS NULL) AND (owner_id = (SELECT auth.uid()))) OR ((workspace_id IS NOT NULL) AND (EXISTS ( SELECT 1
   FROM workspace_members wm
  WHERE ((wm.workspace_id = projects.workspace_id) AND (wm.user_id = (SELECT auth.uid())) AND (wm.role = ANY (ARRAY['owner'::text, 'admin'::text])))))));

-- Milestones table policies
DROP POLICY IF EXISTS "Users can view milestones in accessible projects" ON public.milestones;
CREATE POLICY "Users can view milestones in accessible projects" ON public.milestones
FOR SELECT USING (EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = milestones.project_id) AND (((p.workspace_id IS NULL) AND (p.owner_id = (SELECT auth.uid()))) OR ((p.workspace_id IS NOT NULL) AND (EXISTS ( SELECT 1
           FROM workspace_members wm
          WHERE ((wm.workspace_id = p.workspace_id) AND (wm.user_id = (SELECT auth.uid()))))))))));

DROP POLICY IF EXISTS "Users can create milestones in editable projects" ON public.milestones;
CREATE POLICY "Users can create milestones in editable projects" ON public.milestones
FOR INSERT WITH CHECK (EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = milestones.project_id) AND (((p.workspace_id IS NULL) AND (p.owner_id = (SELECT auth.uid()))) OR ((p.workspace_id IS NOT NULL) AND (EXISTS ( SELECT 1
           FROM workspace_members wm
          WHERE ((wm.workspace_id = p.workspace_id) AND (wm.user_id = (SELECT auth.uid())) AND (wm.role = ANY (ARRAY['owner'::text, 'admin'::text, 'editor'::text]))))))))));

DROP POLICY IF EXISTS "Users can update milestones in editable projects" ON public.milestones;
CREATE POLICY "Users can update milestones in editable projects" ON public.milestones
FOR UPDATE USING (EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = milestones.project_id) AND (((p.workspace_id IS NULL) AND (p.owner_id = (SELECT auth.uid()))) OR ((p.workspace_id IS NOT NULL) AND (EXISTS ( SELECT 1
           FROM workspace_members wm
          WHERE ((wm.workspace_id = p.workspace_id) AND (wm.user_id = (SELECT auth.uid())) AND (wm.role = ANY (ARRAY['owner'::text, 'admin'::text, 'editor'::text]))))))))));

DROP POLICY IF EXISTS "Users can delete milestones from deletable projects" ON public.milestones;
CREATE POLICY "Users can delete milestones from deletable projects" ON public.milestones
FOR DELETE USING (EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = milestones.project_id) AND (((p.workspace_id IS NULL) AND (p.owner_id = (SELECT auth.uid()))) OR ((p.workspace_id IS NOT NULL) AND (EXISTS ( SELECT 1
           FROM workspace_members wm
          WHERE ((wm.workspace_id = p.workspace_id) AND (wm.user_id = (SELECT auth.uid())) AND (wm.role = ANY (ARRAY['owner'::text, 'admin'::text]))))))))));

-- Checklist items table policies
DROP POLICY IF EXISTS "Users can view checklist items in accessible projects" ON public.checklist_items;
CREATE POLICY "Users can view checklist items in accessible projects" ON public.checklist_items
FOR SELECT USING (EXISTS ( SELECT 1
   FROM (milestones m
     JOIN projects p ON ((p.id = m.project_id)))
  WHERE ((m.id = checklist_items.milestone_id) AND (((p.workspace_id IS NULL) AND (p.owner_id = (SELECT auth.uid()))) OR ((p.workspace_id IS NOT NULL) AND (EXISTS ( SELECT 1
           FROM workspace_members wm
          WHERE ((wm.workspace_id = p.workspace_id) AND (wm.user_id = (SELECT auth.uid()))))))))));

DROP POLICY IF EXISTS "Users can create checklist items in editable projects" ON public.checklist_items;
CREATE POLICY "Users can create checklist items in editable projects" ON public.checklist_items
FOR INSERT WITH CHECK (EXISTS ( SELECT 1
   FROM (milestones m
     JOIN projects p ON ((p.id = m.project_id)))
  WHERE ((m.id = checklist_items.milestone_id) AND (((p.workspace_id IS NULL) AND (p.owner_id = (SELECT auth.uid()))) OR ((p.workspace_id IS NOT NULL) AND (EXISTS ( SELECT 1
           FROM workspace_members wm
          WHERE ((wm.workspace_id = p.workspace_id) AND (wm.user_id = (SELECT auth.uid())) AND (wm.role = ANY (ARRAY['owner'::text, 'admin'::text, 'editor'::text]))))))))));

DROP POLICY IF EXISTS "Users can update checklist items in editable projects" ON public.checklist_items;
CREATE POLICY "Users can update checklist items in editable projects" ON public.checklist_items
FOR UPDATE USING (EXISTS ( SELECT 1
   FROM (milestones m
     JOIN projects p ON ((p.id = m.project_id)))
  WHERE ((m.id = checklist_items.milestone_id) AND (((p.workspace_id IS NULL) AND (p.owner_id = (SELECT auth.uid()))) OR ((p.workspace_id IS NOT NULL) AND (EXISTS ( SELECT 1
           FROM workspace_members wm
          WHERE ((wm.workspace_id = p.workspace_id) AND (wm.user_id = (SELECT auth.uid())) AND (wm.role = ANY (ARRAY['owner'::text, 'admin'::text, 'editor'::text]))))))))));

DROP POLICY IF EXISTS "Users can delete checklist items from deletable projects" ON public.checklist_items;
CREATE POLICY "Users can delete checklist items from deletable projects" ON public.checklist_items
FOR DELETE USING (EXISTS ( SELECT 1
   FROM (milestones m
     JOIN projects p ON ((p.id = m.project_id)))
  WHERE ((m.id = checklist_items.milestone_id) AND (((p.workspace_id IS NULL) AND (p.owner_id = (SELECT auth.uid()))) OR ((p.workspace_id IS NOT NULL) AND (EXISTS ( SELECT 1
           FROM workspace_members wm
          WHERE ((wm.workspace_id = p.workspace_id) AND (wm.user_id = (SELECT auth.uid())) AND (wm.role = ANY (ARRAY['owner'::text, 'admin'::text]))))))))));

-- 2. Fix multiple permissive policies for workspace tables

-- Workspace invites: Replace ALL policy with specific operations
DROP POLICY IF EXISTS "Owners and admins can manage invites" ON public.workspace_invites;

CREATE POLICY "Admins can insert invites" ON public.workspace_invites
FOR INSERT WITH CHECK (is_workspace_admin(workspace_id));

CREATE POLICY "Admins can update invites" ON public.workspace_invites
FOR UPDATE USING (is_workspace_admin(workspace_id));

CREATE POLICY "Admins can delete invites" ON public.workspace_invites
FOR DELETE USING (is_workspace_admin(workspace_id));

-- Keep single SELECT policy (combining existing ones)
DROP POLICY IF EXISTS "Workspace members can view invites" ON public.workspace_invites;
CREATE POLICY "Members can view invites" ON public.workspace_invites
FOR SELECT USING (is_workspace_member(workspace_id) OR is_workspace_admin(workspace_id));

-- Workspace members: Replace ALL policy with specific operations  
DROP POLICY IF EXISTS "Owners and admins can manage members" ON public.workspace_members;

CREATE POLICY "Admins can insert members" ON public.workspace_members
FOR INSERT WITH CHECK (is_workspace_admin(workspace_id));

CREATE POLICY "Admins can update members" ON public.workspace_members
FOR UPDATE USING (is_workspace_admin(workspace_id));

CREATE POLICY "Admins can delete members" ON public.workspace_members
FOR DELETE USING (is_workspace_admin(workspace_id));

-- Keep single SELECT policy (combining existing ones)
DROP POLICY IF EXISTS "Members can view workspace members" ON public.workspace_members;
CREATE POLICY "Members can view members" ON public.workspace_members
FOR SELECT USING (is_workspace_member(workspace_id) OR is_workspace_admin(workspace_id));

-- 3. Remove duplicate indexes (handling constraints properly)
DROP INDEX IF EXISTS public.checklist_items_milestone_id_idx;
DROP INDEX IF EXISTS public.focus_sessions_user_id_idx;
DROP INDEX IF EXISTS public.milestones_project_id_idx;
DROP INDEX IF EXISTS public.projects_owner_id_idx;

-- For workspace_invites, drop the duplicate constraint instead
ALTER TABLE public.workspace_invites DROP CONSTRAINT IF EXISTS workspace_invites_token_unique;