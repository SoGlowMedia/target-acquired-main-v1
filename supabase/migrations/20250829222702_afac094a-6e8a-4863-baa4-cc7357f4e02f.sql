
-- Ensure RLS is enabled (should already be)
ALTER TABLE public.checklist_items ENABLE ROW LEVEL SECURITY;

-- Update the existing UPDATE policy to include a WITH CHECK that mirrors USING
ALTER POLICY "Users can update checklist items in editable projects"
ON public.checklist_items
USING (
  EXISTS (
    SELECT 1
    FROM public.milestones m
    JOIN public.projects p ON p.id = m.project_id
    WHERE m.id = checklist_items.milestone_id
      AND (
        (p.workspace_id IS NULL AND p.owner_id = auth.uid())
        OR (
          p.workspace_id IS NOT NULL AND EXISTS (
            SELECT 1
            FROM public.workspace_members wm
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
    FROM public.milestones m
    JOIN public.projects p ON p.id = m.project_id
    WHERE m.id = checklist_items.milestone_id
      AND (
        (p.workspace_id IS NULL AND p.owner_id = auth.uid())
        OR (
          p.workspace_id IS NOT NULL AND EXISTS (
            SELECT 1
            FROM public.workspace_members wm
            WHERE wm.workspace_id = p.workspace_id
              AND wm.user_id = auth.uid()
              AND wm.role = ANY (ARRAY['owner','admin','editor'])
          )
        )
      )
  )
);
