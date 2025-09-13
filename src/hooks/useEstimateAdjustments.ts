import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { type TaskRowWithPerformance } from './useTasksWithPerformance';
import { useToast } from '@/hooks/use-toast';

export interface EstimateAdjustment {
  checklist_id: string;
  task_title: string;
  current_est: number;
  proposed_est: number;
  delta: number;
  rationale: string;
  variance_ratio: number;
  milestone_title?: string;
  is_future_task?: boolean;
}

export interface MilestonePattern {
  milestone_id: string;
  milestone_title: string;
  completed_tasks: number;
  avg_variance_ratio: number;
  total_actual_minutes: number;
  total_estimated_minutes: number;
}

export function useEstimateAdjustments() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { toast } = useToast();

  const generateSuggestions = (
    tasks: TaskRowWithPerformance[], 
    selectedProjectIds?: string[]
  ): EstimateAdjustment[] => {
    const suggestions: EstimateAdjustment[] = [];

    // Filter tasks by selected projects if specified
    const filteredTasks = selectedProjectIds && selectedProjectIds.length > 0
      ? tasks.filter(task => task.project_id && selectedProjectIds.includes(task.project_id))
      : tasks;

    console.log('🔍 Estimate Adjustments Debug:');
    console.log('Total filtered tasks:', filteredTasks.length);
    
    // Separate completed and future tasks - lowered minimum time to 5 minutes
    const allCompletedTasks = filteredTasks.filter(task => task.status === 'done');
    const completedTasks = filteredTasks.filter(task => 
      task.status === 'done' && task.actual_minutes >= 5 && task.est_minutes && task.est_minutes > 0
    );
    
    console.log('All completed tasks:', allCompletedTasks.length);
    console.log('Completed tasks with valid data (≥5min actual, >0 estimated):', completedTasks.length);
    console.log('Completed tasks details:', completedTasks.map(t => ({
      title: t.task_title,
      actual: t.actual_minutes,
      estimated: t.est_minutes,
      ratio: t.actual_minutes / (t.est_minutes || 1)
    })));
    
    const futureTasks = filteredTasks.filter(task => 
      task.status !== 'done' && task.est_minutes && task.est_minutes > 0
    );
    
    console.log('Future tasks:', futureTasks.length);

    // Analyze milestone patterns from completed tasks
    const milestonePatterns = analyzeMilestonePatterns(completedTasks);
    
    // Calculate overall user estimation patterns
    const overallPattern = calculateOverallPattern(completedTasks);

    // Process completed tasks for individual adjustments
    for (const task of completedTasks) {
      const variance_ratio = task.actual_minutes / task.est_minutes;
      let proposed_est = task.est_minutes;
      let rationale = '';

      console.log(`Analyzing task "${task.task_title}": ${task.actual_minutes}min actual vs ${task.est_minutes}min estimated (ratio: ${variance_ratio.toFixed(2)})`);

      // More sensitive thresholds: Suggest increases for overruns (15% or more)
      if (variance_ratio >= 1.15) {
        // Use 5-minute increments for tasks under 60 minutes, 15-minute for longer tasks
        const increment = task.actual_minutes < 60 ? 5 : 15;
        proposed_est = Math.ceil(task.actual_minutes / increment) * increment;
        const overrun_percent = Math.round((variance_ratio - 1) * 100);
        rationale = `+${overrun_percent}% over estimate after ${task.session_count} session${task.session_count !== 1 ? 's' : ''}`;
        console.log(`  → Overrun detected: proposing ${proposed_est}min (${increment}min increments)`);
      }
      // More sensitive: Suggest decreases for underruns (20% under or more)
      else if (variance_ratio <= 0.80) {
        // Use 5-minute increments for tasks under 60 minutes, with 15% buffer, min 5 mins
        const increment = task.actual_minutes < 60 ? 5 : 15;
        const bufferedTime = task.actual_minutes * 1.15;
        proposed_est = Math.max(5, Math.ceil(bufferedTime / increment) * increment);
        const underrun_percent = Math.round((1 - variance_ratio) * 100);
        rationale = `-${underrun_percent}% under estimate after ${task.session_count} session${task.session_count !== 1 ? 's' : ''}`;
        console.log(`  → Underrun detected: proposing ${proposed_est}min (${increment}min increments)`);
      }

      // Only suggest if there's a meaningful change (at least 5 minutes difference)
      if (Math.abs(proposed_est - task.est_minutes) >= 5) {
        console.log(`  → Adding suggestion: ${task.est_minutes}min → ${proposed_est}min (delta: ${proposed_est - task.est_minutes}min)`);
        suggestions.push({
          checklist_id: task.checklist_id,
          task_title: task.task_title || 'Untitled Task',
          current_est: task.est_minutes,
          proposed_est,
          delta: proposed_est - task.est_minutes,
          rationale,
          variance_ratio,
          milestone_title: task.milestone_title || undefined
        });
      } else {
        console.log(`  → Change too small (${Math.abs(proposed_est - task.est_minutes)}min), skipping`);
      }
    }

    // Generate suggestions for future tasks based on patterns - more sensitive thresholds
    console.log(`\n📊 Pattern Analysis: ${completedTasks.length} completed tasks, shouldAdjust: ${overallPattern.shouldAdjustFutureTasks}`);
    console.log('Overall pattern:', overallPattern);
    console.log('Milestone patterns:', milestonePatterns);
    
    if (completedTasks.length >= 2 && overallPattern.shouldAdjustFutureTasks) {
      console.log('Processing future tasks for pattern-based suggestions...');
      
      for (const task of futureTasks) {
        const milestonePattern = milestonePatterns.find(p => p.milestone_id === task.milestone_id);
        
        // Use milestone pattern if available, otherwise use overall pattern
        const adjustmentFactor = milestonePattern?.avg_variance_ratio || overallPattern.avg_variance_ratio;
        
        console.log(`Future task "${task.task_title}": current ${task.est_minutes}min, adjustment factor: ${adjustmentFactor.toFixed(2)}`);
        
        // More sensitive: Only suggest adjustments for consistent patterns (>10% deviation)
        if (Math.abs(adjustmentFactor - 1) >= 0.10) {
          // Use 5-minute increments for shorter estimates, 15-minute for longer estimates  
          const increment = task.est_minutes < 60 ? 5 : 15;
          const adjustedEstimate = task.est_minutes * adjustmentFactor;
          const proposed_est = Math.max(5, Math.ceil(adjustedEstimate / increment) * increment);
          
          console.log(`  → Proposed adjustment: ${task.est_minutes}min → ${proposed_est}min (${increment}min increments)`);
          
          // Reduced minimum change requirement to 5 minutes for future tasks
          if (Math.abs(proposed_est - task.est_minutes) >= 5) {
            const patternSource = milestonePattern ? 
              `milestone "${milestonePattern.milestone_title}" pattern` : 
              `overall pattern from ${completedTasks.length} completed tasks`;
            
            const adjustmentPercent = Math.round((adjustmentFactor - 1) * 100);
            const rationale = adjustmentPercent > 0 ? 
              `Future task: +${adjustmentPercent}% based on ${patternSource}` :
              `Future task: ${adjustmentPercent}% based on ${patternSource}`;

            console.log(`  → Adding future suggestion: delta ${proposed_est - task.est_minutes}min`);
            
            suggestions.push({
              checklist_id: task.checklist_id,
              task_title: task.task_title || 'Untitled Task',
              current_est: task.est_minutes,
              proposed_est,
              delta: proposed_est - task.est_minutes,
              rationale,
              variance_ratio: adjustmentFactor,
              milestone_title: task.milestone_title || undefined,
              is_future_task: true
            });
          } else {
            console.log(`  → Change too small for future task (${Math.abs(proposed_est - task.est_minutes)}min), skipping`);
          }
        } else {
          console.log(`  → Pattern not strong enough (${Math.abs(adjustmentFactor - 1).toFixed(2)} < 0.10)`);
        }
      }
    } else {
      console.log('Not enough data or pattern strength for future task suggestions');
    }

    console.log(`\n✅ Generated ${suggestions.length} total suggestions`);
    console.log('Completed task suggestions:', suggestions.filter(s => !s.is_future_task).length);
    console.log('Future task suggestions:', suggestions.filter(s => s.is_future_task).length);

    // Sort by absolute delta (largest changes first), prioritizing completed tasks
    return suggestions.sort((a, b) => {
      if (a.is_future_task !== b.is_future_task) {
        return a.is_future_task ? 1 : -1; // Completed tasks first
      }
      return Math.abs(b.delta) - Math.abs(a.delta);
    });
  };

  const analyzeMilestonePatterns = (completedTasks: TaskRowWithPerformance[]): MilestonePattern[] => {
    const milestoneMap = new Map<string, {
      tasks: TaskRowWithPerformance[];
      total_actual: number;
      total_estimated: number;
    }>();

    // Group completed tasks by milestone
    completedTasks.forEach(task => {
      if (!task.milestone_id || !task.milestone_title) return;
      
      const existing = milestoneMap.get(task.milestone_id) || {
        tasks: [],
        total_actual: 0,
        total_estimated: 0
      };
      
      existing.tasks.push(task);
      existing.total_actual += task.actual_minutes;
      existing.total_estimated += task.est_minutes || 0;
      
      milestoneMap.set(task.milestone_id, existing);
    });

    // Calculate patterns for milestones with sufficient data
    const patterns: MilestonePattern[] = [];
    
    milestoneMap.forEach((data, milestoneId) => {
      if (data.tasks.length >= 2 && data.total_estimated > 0) {
        const avg_variance_ratio = data.total_actual / data.total_estimated;
        
        patterns.push({
          milestone_id: milestoneId,
          milestone_title: data.tasks[0].milestone_title || 'Untitled Milestone',
          completed_tasks: data.tasks.length,
          avg_variance_ratio,
          total_actual_minutes: data.total_actual,
          total_estimated_minutes: data.total_estimated
        });
      }
    });

    return patterns;
  };

  const calculateOverallPattern = (completedTasks: TaskRowWithPerformance[]) => {
    if (completedTasks.length === 0) {
      return { avg_variance_ratio: 1, shouldAdjustFutureTasks: false };
    }

    const total_actual = completedTasks.reduce((sum, task) => sum + task.actual_minutes, 0);
    const total_estimated = completedTasks.reduce((sum, task) => sum + (task.est_minutes || 0), 0);
    
    if (total_estimated === 0) {
      return { avg_variance_ratio: 1, shouldAdjustFutureTasks: false };
    }

    const avg_variance_ratio = total_actual / total_estimated;
    
    // More sensitive bias detection: Check for consistent directional patterns
    const overrunTasks = completedTasks.filter(task => (task.actual_minutes / (task.est_minutes || 1)) >= 1.15).length;  // 15% or more overrun
    const underrunTasks = completedTasks.filter(task => (task.actual_minutes / (task.est_minutes || 1)) <= 0.80).length; // 20% or more underrun
    const consistentPattern = Math.max(overrunTasks, underrunTasks) >= Math.ceil(completedTasks.length * 0.5); // 50%+ consistency
    
    console.log('Overall pattern calculation:');
    console.log(`  - Average variance ratio: ${avg_variance_ratio.toFixed(2)}`);
    console.log(`  - Overrun tasks (≥15%): ${overrunTasks}/${completedTasks.length}`);
    console.log(`  - Underrun tasks (≥20%): ${underrunTasks}/${completedTasks.length}`);
    console.log(`  - Has consistent pattern (≥50%): ${consistentPattern}`);
    
    // More sensitive: Suggest adjustments if there's a consistent pattern (>8% deviation) and sufficient data (at least 2 completed tasks)
    // OR if there's a clear directional bias (50%+ of tasks consistently over/under)
    const shouldAdjustFutureTasks = completedTasks.length >= 2 && 
      (Math.abs(avg_variance_ratio - 1) >= 0.08 || consistentPattern);
    
    console.log(`  - Should adjust future tasks: ${shouldAdjustFutureTasks}`);
    
    return { avg_variance_ratio, shouldAdjustFutureTasks };
  };

  const applyAdjustments = async (adjustments: Record<string, number>): Promise<void> => {
    if (Object.keys(adjustments).length === 0) {
      toast({
        title: 'No adjustments selected',
        description: 'Please select at least one estimate to update.',
        variant: 'destructive'
      });
      return;
    }

    setLoading(true);
    setError(null);

    try {
      // Batch update checklist items
      const updates = Object.entries(adjustments).map(([checklistId, newEstimate]) => ({
        id: checklistId,
        est_minutes: newEstimate
      }));

      for (const update of updates) {
        const { error: updateError } = await supabase
          .from('checklist_items')
          .update({ est_minutes: update.est_minutes })
          .eq('id', update.id);

        if (updateError) {
          throw updateError;
        }
      }

      toast({
        title: 'Estimates updated successfully',
        description: `Updated ${updates.length} task estimate${updates.length !== 1 ? 's' : ''}. Milestone totals will reflect the changes automatically.`
      });

    } catch (err: any) {
      console.error('Error applying estimate adjustments:', err);
      const errorMessage = err.message || 'Failed to update estimates';
      setError(errorMessage);
      toast({
        title: 'Failed to update estimates',
        description: errorMessage,
        variant: 'destructive'
      });
      throw err;
    } finally {
      setLoading(false);
    }
  };

  return {
    generateSuggestions,
    applyAdjustments,
    loading,
    error
  };
}