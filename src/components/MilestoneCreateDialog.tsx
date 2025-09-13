import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useCreateMilestone } from '@/hooks/useProjectMutations';
import { isValidHex } from '@/lib/colors';

interface MilestoneCreateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string | null;
  projectStartDate?: string | null;
  projectDueDate?: string | null;
}

export function MilestoneCreateDialog({ 
  open, 
  onOpenChange, 
  projectId,
  projectStartDate,
  projectDueDate 
}: MilestoneCreateDialogProps) {
  const [title, setTitle] = useState('');
  const [color, setColor] = useState('#8b5cf6');
  const [startDate, setStartDate] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const createMilestone = useCreateMilestone();

  const validateForm = () => {
    const newErrors: Record<string, string> = {};

    if (!title.trim()) {
      newErrors.title = 'Milestone title is required';
    }

    if (color && !isValidHex(color)) {
      newErrors.color = 'Invalid color format (use #RRGGBB)';
    }

    if (startDate && dueDate && startDate > dueDate) {
      newErrors.dates = 'Start date must be before due date';
    }

    // Validate against project dates
    if (startDate && projectStartDate && startDate < projectStartDate) {
      newErrors.dates = 'Milestone start date must be after project start date';
    }

    if (dueDate && projectDueDate && dueDate > projectDueDate) {
      newErrors.dates = 'Milestone due date must be before project due date';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async () => {
    if (!projectId || !validateForm()) return;

    try {
      await createMilestone.mutateAsync({
        project_id: projectId,
        title: title.trim(),
        color: color || undefined,
        start_date: startDate || null,
        due_date: dueDate || null,
      });

      // Reset form and close dialog
      setTitle('');
      setColor('#8b5cf6');
      setStartDate('');
      setDueDate('');
      setErrors({});
      onOpenChange(false);
    } catch (error) {
      // Error handling is done in the mutation
    }
  };

  const handleOpenChange = (newOpen: boolean) => {
    if (!newOpen) {
      // Reset form when closing
      setTitle('');
      setColor('#8b5cf6');
      setStartDate('');
      setDueDate('');
      setErrors({});
    }
    onOpenChange(newOpen);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>Create New Milestone</DialogTitle>
          <DialogDescription>
            Add a new milestone to organize tasks within your project.
          </DialogDescription>
        </DialogHeader>
        
        <div className="grid gap-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="title">Milestone Title *</Label>
            <Input
              id="title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Enter milestone title..."
              className={errors.title ? 'border-destructive' : ''}
            />
            {errors.title && (
              <p className="text-sm text-destructive">{errors.title}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="color">Color (optional)</Label>
            <div className="flex items-center gap-2">
              <Input
                id="color"
                type="color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                className="w-16 h-10 p-1 border rounded"
              />
              <Input
                value={color}
                onChange={(e) => setColor(e.target.value)}
                placeholder="#8b5cf6"
                className={`flex-1 ${errors.color ? 'border-destructive' : ''}`}
              />
            </div>
            {errors.color && (
              <p className="text-sm text-destructive">{errors.color}</p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="start-date">Start Date (optional)</Label>
              <Input
                id="start-date"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                min={projectStartDate || undefined}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="due-date">Due Date (optional)</Label>
              <Input
                id="due-date"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                max={projectDueDate || undefined}
              />
            </div>
          </div>
          {errors.dates && (
            <p className="text-sm text-destructive">{errors.dates}</p>
          )}

          {(projectStartDate || projectDueDate) && (
            <div className="text-sm text-muted-foreground">
              Project dates: {projectStartDate || 'No start'} to {projectDueDate || 'No end'}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => handleOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={handleSubmit}
            disabled={createMilestone.isPending}
          >
            {createMilestone.isPending ? 'Creating...' : 'Create Milestone'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}