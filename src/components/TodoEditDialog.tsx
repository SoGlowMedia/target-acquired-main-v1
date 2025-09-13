import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Todo, useUpdateTodo } from '@/hooks/useTodos';
import { useGuardedQuery } from '@/lib/guardedQuery';
import { supabase } from '@/integrations/supabase/client';

interface TodoEditDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  todo: Todo | null;
}

interface Project {
  id: string;
  title: string;
  milestones: Milestone[];
}

interface Milestone {
  id: string;
  title: string;
  checklist_items: ChecklistItem[];
}

interface ChecklistItem {
  id: string;
  title: string;
}

export function TodoEditDialog({ open, onOpenChange, todo }: TodoEditDialogProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<'low' | 'medium' | 'high'>('medium');
  const [dueDate, setDueDate] = useState('');
  const [selectedProjectId, setSelectedProjectId] = useState<string>('none');
  const [selectedMilestoneId, setSelectedMilestoneId] = useState<string>('none');
  const [selectedChecklistItemId, setSelectedChecklistItemId] = useState<string>('none');
  
  const updateTodo = useUpdateTodo();

  // Fetch projects with milestones and checklist items
  const { data: projects = [] } = useGuardedQuery(
    async () => {
      const { data, error } = await supabase
        .from('projects')
        .select(`
          id,
          title,
          milestones (
            id,
            title,
            checklist_items (
              id,
              title
            )
          )
        `)
        .order('title');

      if (error) throw error;
      return data as Project[];
    },
    { deps: ['projects-with-milestones-and-checklist'], enabled: open }
  );

  const selectedProject = projects.find(p => p.id === selectedProjectId);
  const selectedMilestone = selectedProject?.milestones.find(m => m.id === selectedMilestoneId);

  // Initialize form when todo changes
  useEffect(() => {
    if (todo) {
      setTitle(todo.title);
      setDescription(todo.description || '');
      setPriority(todo.priority);
      setDueDate(todo.due_date || '');
      setSelectedProjectId(todo.project_id || 'none');
      setSelectedMilestoneId(todo.milestone_id || 'none');
      setSelectedChecklistItemId(todo.checklist_item_id || 'none');
    }
  }, [todo]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!title.trim() || !todo) return;

    updateTodo.mutate(
      {
        id: todo.id,
        data: {
          title: title.trim(),
          description: description.trim() || undefined,
          priority,
          due_date: dueDate || undefined,
          project_id: selectedProjectId === 'none' ? undefined : selectedProjectId,
          milestone_id: selectedMilestoneId === 'none' ? undefined : selectedMilestoneId,
          checklist_item_id: selectedChecklistItemId === 'none' ? undefined : selectedChecklistItemId,
        }
      },
      {
        onSuccess: () => {
          onOpenChange(false);
        },
      }
    );
  };

  if (!todo) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Edit Todo</DialogTitle>
          <DialogDescription>
            Update the todo item details and project linkage.
          </DialogDescription>
        </DialogHeader>
        
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="title">Title</Label>
            <Input
              id="title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Enter task title..."
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="description">Description (optional)</Label>
            <Textarea
              id="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Enter description..."
              rows={3}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Priority</Label>
              <Select value={priority} onValueChange={(value: 'low' | 'medium' | 'high') => setPriority(value)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="low">Low</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="high">High</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="dueDate">Due Date (optional)</Label>
              <Input
                id="dueDate"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-4 border-t pt-4">
            <h4 className="font-medium text-sm">Link to Project (Optional)</h4>
            
            <div className="space-y-2">
              <Label>Project</Label>
              <Select 
                value={selectedProjectId} 
                onValueChange={(value) => {
                  setSelectedProjectId(value);
                  setSelectedMilestoneId('none');
                  setSelectedChecklistItemId('none');
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select project..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No project</SelectItem>
                  {projects.map(project => (
                    <SelectItem key={project.id} value={project.id}>
                      {project.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {selectedProject && selectedProject.milestones.length > 0 && (
              <div className="space-y-2">
                <Label>Milestone</Label>
                <Select 
                  value={selectedMilestoneId} 
                  onValueChange={(value) => {
                    setSelectedMilestoneId(value);
                    setSelectedChecklistItemId('none');
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select milestone..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No milestone</SelectItem>
                    {selectedProject.milestones.map(milestone => (
                      <SelectItem key={milestone.id} value={milestone.id}>
                        {milestone.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {selectedMilestone && selectedMilestone.checklist_items.length > 0 && (
              <div className="space-y-2">
                <Label>Task</Label>
                <Select value={selectedChecklistItemId} onValueChange={setSelectedChecklistItemId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select task..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No specific task</SelectItem>
                    {selectedMilestone.checklist_items.map(item => (
                      <SelectItem key={item.id} value={item.id}>
                        {item.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={!title.trim() || updateTodo.isPending}
            >
              {updateTodo.isPending ? 'Saving...' : 'Save Changes'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}