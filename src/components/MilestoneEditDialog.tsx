import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useUpdateMilestoneTitle } from '@/hooks/useProjectMutations';
import { Milestone } from '@/hooks/useProjectTree';
import { Edit2 } from 'lucide-react';

interface MilestoneEditDialogProps {
  milestone: Milestone;
  children?: React.ReactNode;
}

export function MilestoneEditDialog({ milestone, children }: MilestoneEditDialogProps) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(milestone.title);
  
  const updateTitle = useUpdateMilestoneTitle();
  
  useEffect(() => {
    if (open) {
      setTitle(milestone.title);
    }
  }, [open, milestone.title]);
  
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!title.trim()) return;
    
    updateTitle.mutate({
      milestoneId: milestone.id,
      title: title.trim()
    });
    
    setOpen(false);
  };
  
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {children || (
          <Button variant="ghost" size="sm">
            <Edit2 className="h-4 w-4" />
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Edit Milestone</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="milestone-title">Milestone Title</Label>
            <Input
              id="milestone-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Enter milestone title..."
              required
            />
          </div>
          
          <div className="flex justify-end gap-2">
            <Button 
              type="button" 
              variant="outline" 
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button 
              type="submit" 
              disabled={updateTitle.isPending || !title.trim()}
            >
              {updateTitle.isPending ? 'Saving...' : 'Save Changes'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}