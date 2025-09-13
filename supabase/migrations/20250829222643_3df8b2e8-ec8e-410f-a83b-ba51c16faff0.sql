
-- Fix RLS for checklist_items UPDATE so updated rows pass WITH CHECK as well as USING

-- 1) Drop the current UPDATE policy (it only has USING)
DROP POLICY IF EXISTS "Users can update checklist items in editable projects" ON public.checklist_items;

-- 2) Recreate it with both USING and WITH CHECK mirroring the existing logic
CREATE POLICY "Users can update checklist items in editable projects"
ON public.checklist_items
FOR UPDATE
USING (
  EXISTS (
    SELECT 1
    FROM milestones m
    JOIN projects p ON p.id = m.project_id
    WHERE m.id = checklist_items.milestone_id
      AND (
        (p.workspace_id IS NULL AND p.owner_id = auth.uid())
        OR (
          p.workspace_id IS NOT NULL
          AND EXISTS (
            SELECT 1
            FROM workspace_members wm
            WHERE wm.workspace_id = p.workspace_id
              AND wm.user_id = auth.uid()
              AND wm.role = ANY (ARRAY['owner','admin','editor'])
          )
        )
      )
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM milestones m
    JOIN projects p ON p.id = m.project_id
    WHERE m.id = checklist_items.milestone_id
      AND (
        (p.workspace_id IS NULL AND p.owner_id = auth.uid())
        OR (
          p.workspace_id IS NOT NULL
          AND EXISTS (
            SELECT 1
            FROM workspace_members wm
            WHERE wm.workspace_id = p.workspace_id
              AND wm.user_id = auth.uid()
              AND wm.role = ANY (ARRAY['owner','admin','editor'])
          )
        )
      )
  )
);
