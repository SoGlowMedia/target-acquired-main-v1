import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Plan } from '@/hooks/useAIPlanner';
import { usePlanValidation } from '@/hooks/usePlanValidation';
import { PlanValidationMessage } from './PlanValidationMessage';
import { applyPlan, ApplyPlanError } from '@/lib/applyPlan';
import { useToast } from '@/hooks/use-toast';
import { minutesToHours, hoursToMinutes } from '@/lib/utils';

interface PlanFormExampleProps {
  initialPlan: Plan;
  onPlanApplied?: (result: any) => void;
  workspaceId?: string | 'personal';
}

export function PlanFormExample({ initialPlan, onPlanApplied, workspaceId }: PlanFormExampleProps) {
  const [plan, setPlan] = useState<Plan>(initialPlan);
  const [applying, setApplying] = useState(false);
  const { toast } = useToast();
  
  const {
    validation,
    validateMilestone,
    validateChecklistItem,
    validateEstimate,
    getItemColor,
    setFieldError,
    clearErrors,
    canApplyPlan
  } = usePlanValidation(plan);

  // Sync internal state with prop changes
  useEffect(() => {
    setPlan(initialPlan);
    clearErrors(); // Clear any previous validation errors
  }, [initialPlan, clearErrors]);

  const handleProjectChange = (field: 'title' | 'color' | 'startDate' | 'dueDate', value: string) => {
    setPlan(prev => ({
      ...prev,
      project: {
        ...prev.project,
        [field]: value
      }
    }));
  };

  const handleMilestoneChange = (
    milestoneIndex: number,
    field: 'title' | 'color' | 'startDate' | 'dueDate',
    value: string
  ) => {
    setPlan(prev => {
      const updated = { ...prev };
      updated.milestones[milestoneIndex] = {
        ...updated.milestones[milestoneIndex],
        [field]: value
      };
      return updated;
    });

    // Validate milestone dates when they change
    if (field === 'startDate' || field === 'dueDate') {
      const milestone = plan.milestones[milestoneIndex];
      const startDate = field === 'startDate' ? value : milestone.startDate;
      const endDate = field === 'dueDate' ? value : milestone.dueDate;
      
      const result = validateMilestone(milestoneIndex, startDate, endDate);
      const errorKey = `milestone-${milestoneIndex}-dates`;
      
      setFieldError(errorKey, result.valid ? null : result.error || 'Invalid dates');
    }
  };

  const handleEstimateChange = (
    milestoneIndex: number,
    itemIndex: number,
    value: string
  ) => {
    const hoursValue = parseFloat(value) || 0;
    const minutesValue = hoursToMinutes(hoursValue);
    
    setPlan(prev => {
      const updated = { ...prev };
      updated.milestones[milestoneIndex].checklistItems[itemIndex] = {
        ...updated.milestones[milestoneIndex].checklistItems[itemIndex],
        estMinutes: minutesValue
      };
      return updated;
    });

    // Validate estimate
    const errorKey = `estimate-${milestoneIndex}-${itemIndex}`;
    setFieldError(errorKey, validateEstimate(minutesValue) ? null : 'Estimate must be 0 or greater');
  };

  const handleItemDateChange = (
    milestoneIndex: number,
    itemIndex: number,
    field: 'startDate' | 'dueDate',
    value: string
  ) => {
    setPlan(prev => {
      const updated = { ...prev };
      updated.milestones[milestoneIndex].checklistItems[itemIndex] = {
        ...updated.milestones[milestoneIndex].checklistItems[itemIndex],
        [field]: value || undefined
      };
      return updated;
    });

    // Validate item dates
    const item = plan.milestones[milestoneIndex].checklistItems[itemIndex];
    const startDate = field === 'startDate' ? value : item.startDate;
    const endDate = field === 'dueDate' ? value : item.dueDate;
    
    const result = validateChecklistItem(milestoneIndex, itemIndex, startDate, endDate);
    const errorKey = `item-${milestoneIndex}-${itemIndex}-dates`;
    
    setFieldError(errorKey, result.valid ? null : result.error || 'Invalid dates');
  };

  const handleApplyPlan = async () => {
    if (!canApplyPlan) {
      toast({
        title: "Cannot Apply Plan",
        description: "Please fix validation errors first.",
        variant: "destructive"
      });
      return;
    }

    setApplying(true);
    try {
      const result = await applyPlan(plan, workspaceId ? { workspaceId } : undefined);
      
      toast({
        title: "Plan Applied Successfully!",
        description: `Created project with ${result.milestoneIds.length} milestones and ${result.checklistItemIds.length} tasks.`
      });
      
      onPlanApplied?.(result);
    } catch (error) {
      console.error('Failed to apply plan:', error);
      
      if (error instanceof ApplyPlanError) {
        toast({
          title: "Failed to Apply Plan",
          description: `Error during ${error.operation}: ${error.message}`,
          variant: "destructive"
        });
      } else {
        toast({
          title: "Unexpected Error",
          description: "Failed to apply plan. Please try again.",
          variant: "destructive"
        });
      }
    } finally {
      setApplying(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Validation Status */}
      <PlanValidationMessage validation={validation} />

      {/* Project Section */}
      <Card>
        <CardHeader>
          <CardTitle>Project Details</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label htmlFor="project-title">Project Title</Label>
              <Input
                id="project-title"
                value={plan.project.title}
                onChange={(e) => handleProjectChange('title', e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="project-color">Color</Label>
              <div className="flex gap-2">
                <Input
                  id="project-color"
                  type="color"
                  value={plan.project.color}
                  onChange={(e) => handleProjectChange('color', e.target.value)}
                  className="w-20"
                />
                <Input
                  value={plan.project.color}
                  onChange={(e) => handleProjectChange('color', e.target.value)}
                  placeholder="#7957FF"
                />
              </div>
            </div>
            <div>
              <Label htmlFor="project-start">Start Date</Label>
              <Input
                id="project-start"
                type="date"
                value={plan.project.startDate}
                onChange={(e) => handleProjectChange('startDate', e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="project-due">Due Date</Label>
              <Input
                id="project-due"
                type="date"
                value={plan.project.dueDate}
                onChange={(e) => handleProjectChange('dueDate', e.target.value)}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Milestones Section */}
      <div className="space-y-4">
        {plan.milestones.map((milestone, milestoneIndex) => (
          <Card key={milestoneIndex}>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <div 
                  className="w-4 h-4 rounded"
                  style={{ backgroundColor: milestone.color }}
                />
                Milestone {milestoneIndex + 1}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label>Milestone Title</Label>
                  <Input
                    value={milestone.title}
                    onChange={(e) => handleMilestoneChange(milestoneIndex, 'title', e.target.value)}
                  />
                </div>
                <div>
                  <Label>Color</Label>
                  <div className="flex gap-2">
                    <Input
                      type="color"
                      value={milestone.color}
                      onChange={(e) => handleMilestoneChange(milestoneIndex, 'color', e.target.value)}
                      className="w-20"
                    />
                    <Input
                      value={milestone.color}
                      onChange={(e) => handleMilestoneChange(milestoneIndex, 'color', e.target.value)}
                      placeholder="#7957FF"
                    />
                  </div>
                </div>
                <div>
                  <Label>Start Date</Label>
                  <Input
                    type="date"
                    value={milestone.startDate}
                    onChange={(e) => handleMilestoneChange(milestoneIndex, 'startDate', e.target.value)}
                  />
                </div>
                <div>
                  <Label>Due Date</Label>
                  <Input
                    type="date"
                    value={milestone.dueDate}
                    onChange={(e) => handleMilestoneChange(milestoneIndex, 'dueDate', e.target.value)}
                  />
                </div>
              </div>

              {/* Checklist Items */}
              {milestone.checklistItems.length > 0 && (
                <div className="space-y-2">
                  <Label>Tasks</Label>
                  <div className="space-y-3">
                    {milestone.checklistItems.map((item, itemIndex) => (
                      <div key={itemIndex} className="p-3 border rounded-lg space-y-2">
                        <div className="flex items-center gap-2">
                          <div 
                            className="w-3 h-3 rounded"
                            style={{ backgroundColor: getItemColor(milestone.color) }}
                          />
                          <span className="flex-1 font-medium">{item.title}</span>
                          <div className="flex items-center gap-1">
                            <Input
                              type="number"
                              min="0"
                              step="0.5"
                              value={minutesToHours(item.estMinutes)}
                              onChange={(e) => handleEstimateChange(milestoneIndex, itemIndex, e.target.value)}
                              className="w-20"
                            />
                            <Badge variant="secondary" className="text-xs">hrs</Badge>
                          </div>
                        </div>
                        
                        {/* Task Date Fields */}
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <Label className="text-xs text-muted-foreground">Start Date</Label>
                            <Input
                              type="date"
                              value={item.startDate || ''}
                              onChange={(e) => handleItemDateChange(milestoneIndex, itemIndex, 'startDate', e.target.value)}
                              className="text-xs"
                            />
                          </div>
                          <div>
                            <Label className="text-xs text-muted-foreground">Due Date</Label>
                            <Input
                              type="date"
                              value={item.dueDate || ''}
                              onChange={(e) => handleItemDateChange(milestoneIndex, itemIndex, 'dueDate', e.target.value)}
                              className="text-xs"
                            />
                          </div>
                        </div>
                        
                        {/* Show validation error for this item */}
                        {validation.fieldErrors[`item-${milestoneIndex}-${itemIndex}-dates`] && (
                          <div className="text-xs text-destructive">
                            {validation.fieldErrors[`item-${milestoneIndex}-${itemIndex}-dates`]}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Apply Button */}
      <div className="flex justify-end">
        <Button 
          onClick={handleApplyPlan}
          disabled={!canApplyPlan || applying}
          size="lg"
        >
          {applying ? 'Applying Plan...' : 'Apply Plan'}
        </Button>
      </div>
    </div>
  );
}