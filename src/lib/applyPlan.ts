import { supabase } from "@/integrations/supabase/client";
import { Plan } from "@/hooks/useAIPlanner";

export interface ApplyPlanResult {
  projectId: string;
  milestoneIds: string[];
  checklistItemIds: string[];
}

export class ApplyPlanError extends Error {
  constructor(
    message: string,
    public operation: string,
    public details?: any
  ) {
    super(message);
    this.name = 'ApplyPlanError';
  }
}

export interface ApplyPlanOptions {
  workspaceId?: string | 'personal';
}

export async function applyPlan(plan: Plan, options?: ApplyPlanOptions): Promise<ApplyPlanResult> {
  const milestoneIds: string[] = [];
  const checklistItemIds: string[] = [];

  try {
    // Get current user
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) {
      throw new ApplyPlanError(
        'User must be authenticated to apply plan',
        'authentication',
        userError
      );
    }

    // 1) Project (create or update)
    let projectId = plan.project.id ?? null;
    
    if (!projectId) {
      console.log('Creating new project:', plan.project.title);
      
      // Prepare project data with optional workspace_id
      const projectData: any = {
        title: plan.project.title,
        color: plan.project.color,
        start_date: plan.project.startDate,
        due_date: plan.project.dueDate,
        owner_id: user.id
      };
      
      // Only include workspace_id if it's provided and not 'personal'
      // Add simple UUID format validation for safety
      if (options?.workspaceId && options.workspaceId !== 'personal') {
        const isValidUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(options.workspaceId);
        if (isValidUUID) {
          projectData.workspace_id = options.workspaceId;
        }
      }
      
      const { data, error } = await supabase
        .from("projects")
        .insert(projectData)
        .select("id")
        .single();
        
      if (error) {
        throw new ApplyPlanError(
          `Failed to create project: ${error.message}`,
          'create_project',
          error
        );
      }
      
      if (!data?.id) {
        throw new ApplyPlanError(
          'Project creation succeeded but no ID was returned',
          'create_project'
        );
      }
      
      projectId = data.id;
      console.log('Created project with ID:', projectId);
    } else {
      console.log('Updating existing project:', projectId);
      const { error } = await supabase
        .from("projects")
        .update({
          title: plan.project.title,
          color: plan.project.color,
          start_date: plan.project.startDate,
          due_date: plan.project.dueDate
        })
        .eq("id", projectId);
        
      if (error) {
        throw new ApplyPlanError(
          `Failed to update project: ${error.message}`,
          'update_project',
          error
        );
      }
    }

    // 2) Milestones + 3) Checklist items
    for (let i = 0; i < plan.milestones.length; i++) {
      const milestone = plan.milestones[i];
      let milestoneId = milestone.id ?? null;
      
      if (!milestoneId) {
        console.log('Creating milestone:', milestone.title);
        const { data, error } = await supabase
          .from("milestones")
          .insert({
            project_id: projectId,
            title: milestone.title,
            color: milestone.color,
            start_date: milestone.startDate,
            due_date: milestone.dueDate,
            order_index: i
          })
          .select("id")
          .single();
          
        if (error) {
          throw new ApplyPlanError(
            `Failed to create milestone "${milestone.title}": ${error.message}`,
            'create_milestone',
            { milestone, error }
          );
        }
        
        if (!data?.id) {
          throw new ApplyPlanError(
            `Milestone creation succeeded but no ID was returned for "${milestone.title}"`,
            'create_milestone',
            milestone
          );
        }
        
        milestoneId = data.id;
        milestoneIds.push(milestoneId);
        console.log('Created milestone with ID:', milestoneId);
      } else {
        console.log('Updating milestone:', milestoneId);
        const { error } = await supabase
          .from("milestones")
          .update({
            title: milestone.title,
            color: milestone.color,
            start_date: milestone.startDate,
            due_date: milestone.dueDate,
            order_index: i
          })
          .eq("id", milestoneId);
          
        if (error) {
          throw new ApplyPlanError(
            `Failed to update milestone "${milestone.title}": ${error.message}`,
            'update_milestone',
            { milestone, error }
          );
        }
        
        milestoneIds.push(milestoneId);
      }

      // Handle checklist items for this milestone
      if (milestone.checklistItems?.length) {
        for (let j = 0; j < milestone.checklistItems.length; j++) {
          const checklistItem = milestone.checklistItems[j];
          
          if (!checklistItem.id) {
            console.log('Creating checklist item:', checklistItem.title);
            const { data, error } = await supabase
              .from("checklist_items")
              .insert({
                milestone_id: milestoneId,
                title: checklistItem.title,
                est_minutes: checklistItem.estMinutes ?? 0,
                start_date: checklistItem.startDate || milestone.startDate || plan.project.startDate,
                due_date: checklistItem.dueDate || milestone.dueDate || plan.project.dueDate,
                order_index: j,
                status: 'todo'
              })
              .select("id")
              .single();
              
            if (error) {
              throw new ApplyPlanError(
                `Failed to create checklist item "${checklistItem.title}": ${error.message}`,
                'create_checklist_item',
                { checklistItem, error }
              );
            }
            
            if (data?.id) {
              checklistItemIds.push(data.id);
              console.log('Created checklist item with ID:', data.id);
            }
          } else {
            console.log('Updating checklist item:', checklistItem.id);
            const { error } = await supabase
              .from("checklist_items")
              .update({
                title: checklistItem.title,
                est_minutes: checklistItem.estMinutes ?? 0,
                start_date: checklistItem.startDate || milestone.startDate || plan.project.startDate,
                due_date: checklistItem.dueDate || milestone.dueDate || plan.project.dueDate,
                order_index: j
              })
              .eq("id", checklistItem.id);
              
            if (error) {
              throw new ApplyPlanError(
                `Failed to update checklist item "${checklistItem.title}": ${error.message}`,
                'update_checklist_item',
                { checklistItem, error }
              );
            }
            
            checklistItemIds.push(checklistItem.id);
          }
        }
      }
    }

    console.log('Plan applied successfully:', {
      projectId,
      milestoneCount: milestoneIds.length,
      checklistItemCount: checklistItemIds.length
    });

    return {
      projectId,
      milestoneIds,
      checklistItemIds
    };

  } catch (error) {
    // Re-throw ApplyPlanError as-is, wrap other errors
    if (error instanceof ApplyPlanError) {
      throw error;
    }
    
    throw new ApplyPlanError(
      `Unexpected error while applying plan: ${error instanceof Error ? error.message : 'Unknown error'}`,
      'unknown',
      error
    );
  }
}