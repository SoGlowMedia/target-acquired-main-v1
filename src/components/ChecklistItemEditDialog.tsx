import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';    
import { useUpdateChecklistItem } from '@/hooks/useProjectMutations';
import { minutesToHours, hoursToMinutes } from '@/lib/utils';
import { ChecklistItem } from '@/hooks/useProjectTree';
import { Edit2 } from 'lucide-react';
import { format } from 'date-fns';

interface ChecklistItemEditDialogProps {
  item: ChecklistItem;
  children?: React.ReactNode;
}

export function ChecklistItemEditDialog({ item, children }: ChecklistItemEditDialogProps) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(item.title);
  const [estHours, setEstHours] = useState(
    item.est_minutes ? minutesToHours(item.est_minutes).toString() : ''
  );
  const [startDate, setStartDate] = useState(
    item.start_date || ''
  );
  const [dueDate, setDueDate] = useState(
    item.due_date || ''
  );
  
  const updateItem = useUpdateChecklistItem();
  
  useEffect(() => {
    if (open) {
      setTitle(item.title);
      setEstHours(item.est_minutes ? minutesToHours(item.est_minutes).toString() : '');
      setStartDate(item.start_date || '');
      setDueDate(item.due_date || '');
    }
  }, [open, item.title, item.est_minutes, item.start_date, item.due_date]);
  
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!title.trim()) return;
    
    const hours = estHours.trim() ? parseFloat(estHours) : null;
    if (estHours.trim() && (isNaN(hours!) || hours! <= 0)) return;
    
    // Validate dates
    if (startDate && dueDate && startDate > dueDate) {
      return; // Invalid date range
    }
    
    const minutes = hours ? hoursToMinutes(hours) : null;
    updateItem.mutate({
      itemId: item.id,
      title: title.trim(),
      est_minutes: minutes,
      start_date: startDate || null,
      due_date: dueDate || null,
      skipAutoPriority: true // Skip auto priority when editing existing items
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
          <DialogTitle>Edit Checklist Item</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="item-title">Title</Label>
            <Input
              id="item-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Enter item title..."
              required
            />
          </div>
          
          <div className="space-y-2">
            <Label htmlFor="item-estimate">Estimate (hours)</Label>
            <Input
              id="item-estimate"
              type="number"
              min="0"
              step="0.25"
              value={estHours}
              onChange={(e) => setEstHours(e.target.value)}
              placeholder="Optional estimate in hours"
            />
          </div>
          
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="item-start-date">Start Date</Label>
              <Input
                id="item-start-date"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="item-due-date">Due Date</Label>
              <Input
                id="item-due-date"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </div>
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
              disabled={updateItem.isPending || !title.trim()}
            >
              {updateItem.isPending ? 'Saving...' : 'Save Changes'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}