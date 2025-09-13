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
import { useCreateProject } from '@/hooks/useProjectMutations';
import { useWorkspaceContext } from '@/contexts/WorkspaceContext';
import { isValidHex } from '@/lib/colors';

interface ProjectCreateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceType?: 'personal' | 'shared';
}

export function ProjectCreateDialog({ open, onOpenChange, workspaceType }: ProjectCreateDialogProps) {
  const [title, setTitle] = useState('');
  const [color, setColor] = useState('#3b82f6');
  const [startDate, setStartDate] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const { currentWorkspace } = useWorkspaceContext();
  const createProject = useCreateProject();

  const validateForm = () => {
    const newErrors: Record<string, string> = {};

    if (!title.trim()) {
      newErrors.title = 'Project title is required';
    }

    if (color && !isValidHex(color)) {
      newErrors.color = 'Invalid color format (use #RRGGBB)';
    }

    if (startDate && dueDate && startDate > dueDate) {
      newErrors.dates = 'Start date must be before due date';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async () => {
    if (!validateForm()) return;

    // Guard rail: prevent creating shared projects without selecting a workspace
    if (workspaceType === 'shared' && currentWorkspace === 'personal') {
      setErrors({ workspace: 'Please select a specific shared workspace before creating the project.' });
      return;
    }

    try {
      await createProject.mutateAsync({
        title: title.trim(),
        color: color || undefined,
        start_date: startDate || null,
        due_date: dueDate || null,
        workspace_id: currentWorkspace === 'personal' ? null : currentWorkspace,
      });

      // Reset form and close dialog
      setTitle('');
      setColor('#3b82f6');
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
      setColor('#3b82f6');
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
          <DialogTitle>Create New Project</DialogTitle>
          <DialogDescription>
            Create a new {currentWorkspace === 'personal' ? 'personal' : 'shared'} project to organize your work and track progress.
          </DialogDescription>
        </DialogHeader>
        
        <div className="grid gap-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="title">Project Title *</Label>
            <Input
              id="title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Enter project title..."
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
                placeholder="#3b82f6"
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
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="due-date">Due Date (optional)</Label>
              <Input
                id="due-date"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </div>
          </div>
          {errors.dates && (
            <p className="text-sm text-destructive">{errors.dates}</p>
          )}
          {errors.workspace && (
            <p className="text-sm text-destructive">{errors.workspace}</p>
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
            disabled={createProject.isPending}
          >
            {createProject.isPending ? 'Creating...' : 'Create Project'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}