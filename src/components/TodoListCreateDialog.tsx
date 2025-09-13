import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useCreateTodoList } from '@/hooks/useTodoLists';
import { useAuth } from '@/contexts/AuthProvider';
import { useGuardedQuery } from '@/lib/guardedQuery';
import { supabase } from '@/integrations/supabase/client';

interface TodoListCreateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface Project {
  id: string;
  title: string;
  milestones: Milestone[];
}

interface Milestone {
  id: string;
  title: string;
}

const colors = [
  { name: 'Default', value: '' },
  { name: 'Blue', value: '217 91% 60%' },
  { name: 'Green', value: '142 71% 45%' },
  { name: 'Orange', value: '25 95% 53%' },
  { name: 'Red', value: '0 84% 60%' },
  { name: 'Purple', value: '271 91% 65%' },
  { name: 'Pink', value: '330 81% 60%' },
  { name: 'Teal', value: '173 80% 40%' },
  { name: 'Indigo', value: '239 84% 67%' },
];

export function TodoListCreateDialog({ open, onOpenChange }: TodoListCreateDialogProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [selectedColor, setSelectedColor] = useState('');
  const [selectedProjectId, setSelectedProjectId] = useState<string>('none');
  const [selectedMilestoneId, setSelectedMilestoneId] = useState<string>('none');
  
  const { signedIn, loading } = useAuth();
  const createTodoList = useCreateTodoList();

  // Fetch projects with milestones
  const { data: projects = [] } = useGuardedQuery(
    async () => {
      const { data, error } = await supabase
        .from('projects')
        .select(`
          id,
          title,
          milestones (
            id,
            title
          )
        `)
        .order('title');

      if (error) throw error;
      return data as Project[];
    },
    { deps: ['projects-with-milestones'], enabled: open }
  );

  const selectedProject = projects.find(p => p.id === selectedProjectId);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!title.trim()) return;
    
    if (!signedIn) {
      // This shouldn't happen if button is disabled, but extra safety
      return;
    }

    createTodoList.mutate(
      {
        title: title.trim(),
        description: description.trim() || undefined,
        color: selectedColor || undefined,
        project_id: selectedProjectId === 'none' ? undefined : selectedProjectId,
        milestone_id: selectedMilestoneId === 'none' ? undefined : selectedMilestoneId,
      },
      {
        onSuccess: () => {
          setTitle('');
          setDescription('');
          setSelectedColor('');
          setSelectedProjectId('none');
          setSelectedMilestoneId('none');
          onOpenChange(false);
        },
      }
    );
  };

  // Reset dependent selections when parent changes
  const handleProjectChange = (projectId: string) => {
    setSelectedProjectId(projectId);
    setSelectedMilestoneId('none');
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Create Todo List</DialogTitle>
          <DialogDescription>
            Create a new todo list to organize your tasks with custom colors and descriptions.
          </DialogDescription>
        </DialogHeader>
        
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="title">Title</Label>
            <Input
              id="title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Enter list title..."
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

          <div className="grid grid-cols-1 gap-4">
            <div>
              <Label>Link to Project (Optional)</Label>
              <Select value={selectedProjectId} onValueChange={handleProjectChange}>
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder="Select a project..." />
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
              <div>
                <Label>Link to Milestone (Optional)</Label>
                <Select value={selectedMilestoneId} onValueChange={setSelectedMilestoneId}>
                  <SelectTrigger className="mt-1">
                    <SelectValue placeholder="Select a milestone..." />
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
          </div>

          <div className="space-y-2">
            <Label>Color Theme</Label>
            <div className="flex flex-wrap gap-2">
              {colors.map((color) => (
                <button
                  key={color.name}
                  type="button"
                  onClick={() => setSelectedColor(color.value)}
                  className={`w-6 h-6 rounded-full border-2 ${
                    selectedColor === color.value
                      ? 'border-foreground'
                      : 'border-muted-foreground/20'
                  }`}
                  style={{
                    backgroundColor: color.value ? `hsl(${color.value})` : 'hsl(var(--muted))',
                  }}
                  title={color.name}
                />
              ))}
            </div>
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
              disabled={!title.trim() || createTodoList.isPending || !signedIn || loading}
            >
              {createTodoList.isPending ? 'Creating...' : !signedIn ? 'Sign in required' : 'Create List'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}