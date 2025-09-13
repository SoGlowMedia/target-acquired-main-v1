import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { X } from 'lucide-react';
import { useProjectNotes } from '@/hooks/useProjectNotes';
import { useGuardedQuery } from '@/lib/guardedQuery';
import { supabase } from '@/integrations/supabase/client';
import { NoteFileUploadZone } from '@/components/NoteFileUploadZone';
import { useNoteAttachments } from '@/hooks/useNoteAttachments';

interface CreateNoteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialContext?: {
    projectId?: string;
    milestoneId?: string;
    checklistItemId?: string;
  };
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

export function CreateNoteDialog({ open, onOpenChange, initialContext }: CreateNoteDialogProps) {
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [selectedProjectId, setSelectedProjectId] = useState<string>('none');
  const [selectedMilestoneId, setSelectedMilestoneId] = useState<string>('none');
  const [selectedChecklistItemId, setSelectedChecklistItemId] = useState<string>('none');
  const [tags, setTags] = useState<string[]>([]);
  const [newTag, setNewTag] = useState('');
  const [links, setLinks] = useState<string[]>([]);
  const [newLink, setNewLink] = useState('');
  const [selectedFiles, setSelectedFiles] = useState<any[]>([]);

  const { createNote, isLoading } = useProjectNotes();
  const { uploadFiles } = useNoteAttachments();

  // Update selections when initialContext changes
  useEffect(() => {
    if (open && initialContext) {
      setSelectedProjectId(initialContext.projectId || 'none');
      setSelectedMilestoneId(initialContext.milestoneId || 'none');
      setSelectedChecklistItemId(initialContext.checklistItemId || 'none');
    }
  }, [open, initialContext]);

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
    { deps: ['projects-with-structure'], enabled: open }
  );

  const selectedProject = projects.find(p => p.id === selectedProjectId);
  const selectedMilestone = selectedProject?.milestones.find(m => m.id === selectedMilestoneId);

  const handleSave = () => {
    if (!title.trim()) return;

    // Create the note - the mutation will handle success/error internally
    createNote({
      title: title.trim(),
      content: content.trim() || undefined,
      projectId: selectedProjectId === 'none' ? undefined : selectedProjectId,
      milestoneId: selectedMilestoneId === 'none' ? undefined : selectedMilestoneId,
      checklistItemId: selectedChecklistItemId === 'none' ? undefined : selectedChecklistItemId,
      tags,
      links
    });

    // Reset form (file upload will be enhanced in future iteration)
    setTitle('');
    setContent('');
    setSelectedProjectId('none');
    setSelectedMilestoneId('none');
    setSelectedChecklistItemId('none');
    setTags([]);
    setNewTag('');
    setLinks([]);
    setNewLink('');
    setSelectedFiles([]);
    onOpenChange(false);
  };

  const addTag = () => {
    if (newTag.trim() && !tags.includes(newTag.trim())) {
      setTags([...tags, newTag.trim()]);
      setNewTag('');
    }
  };

  const removeTag = (tagToRemove: string) => {
    setTags(tags.filter(tag => tag !== tagToRemove));
  };

  const addLink = () => {
    if (newLink.trim() && !links.includes(newLink.trim())) {
      // Basic URL validation
      const urlPattern = /^(https?:\/\/)?([\da-z\.-]+)\.([a-z\.]{2,6})([\/\w \.-]*)*\/?$/;
      const url = newLink.trim();
      const formattedUrl = url.startsWith('http') ? url : `https://${url}`;
      
      if (urlPattern.test(url) || urlPattern.test(formattedUrl)) {
        setLinks([...links, formattedUrl]);
        setNewLink('');
      }
    }
  };

  const removeLink = (linkToRemove: string) => {
    setLinks(links.filter(link => link !== linkToRemove));
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addTag();
    }
  };

  const handleLinkKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addLink();
    }
  };

  // Reset dependent selections when parent changes
  const handleProjectChange = (projectId: string) => {
    setSelectedProjectId(projectId);
    setSelectedMilestoneId('none');
    setSelectedChecklistItemId('none');
  };

  const handleMilestoneChange = (milestoneId: string) => {
    setSelectedMilestoneId(milestoneId);
    setSelectedChecklistItemId('none');
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[600px]">
        <DialogHeader>
          <DialogTitle>Create New Note</DialogTitle>
          <DialogDescription>
            Create a note and optionally link it to a project, milestone, or task.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div>
            <Label htmlFor="title">Note Title</Label>
            <Input
              id="title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Enter a title for your note..."
              className="mt-1"
            />
          </div>

          <div>
            <Label htmlFor="content">Content</Label>
            <Textarea
              id="content"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Write your note content here..."
              className="mt-1 min-h-[150px]"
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
                <Select value={selectedMilestoneId} onValueChange={handleMilestoneChange}>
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

            {selectedMilestone && selectedMilestone.checklist_items.length > 0 && (
              <div>
                <Label>Link to Task (Optional)</Label>
                <Select value={selectedChecklistItemId} onValueChange={setSelectedChecklistItemId}>
                  <SelectTrigger className="mt-1">
                    <SelectValue placeholder="Select a task..." />
                  </SelectTrigger>
                <SelectContent>
                    <SelectItem value="none">No task</SelectItem>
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

          <div>
            <Label htmlFor="tags">Tags</Label>
            <div className="mt-1 space-y-2">
              <Input
                id="tags"
                value={newTag}
                onChange={(e) => setNewTag(e.target.value)}
                onKeyPress={handleKeyPress}
                placeholder="Add tags to categorize this note..."
              />
              {tags.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {tags.map((tag) => (
                    <Badge key={tag} variant="secondary" className="flex items-center gap-1">
                      {tag}
                      <button
                        onClick={() => removeTag(tag)}
                        className="ml-1 hover:bg-destructive/20 rounded-full p-0.5"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </Badge>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div>
            <Label htmlFor="links">Links</Label>
            <div className="mt-1 space-y-2">
              <Input
                id="links"
                value={newLink}
                onChange={(e) => setNewLink(e.target.value)}
                onKeyPress={handleLinkKeyPress}
                placeholder="Add a link (e.g., https://example.com)..."
              />
              {links.length > 0 && (
                <div className="space-y-2">
                  {links.map((link, index) => (
                    <div key={index} className="flex items-center justify-between p-2 border rounded-lg">
                      <a 
                        href={link} 
                        target="_blank" 
                        rel="noopener noreferrer" 
                        className="text-sm text-primary hover:underline truncate flex-1"
                      >
                        {link}
                      </a>
                      <button
                        onClick={() => removeLink(link)}
                        className="ml-2 hover:bg-destructive/20 rounded-full p-1"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* File Upload Section */}
          <div>
            <Label>Attachments</Label>
            <div className="mt-1">
              <NoteFileUploadZone
                onFilesSelected={setSelectedFiles}
                maxFiles={5}
                maxSizeInMB={10}
                disabled={isLoading}
              />
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={!title.trim() || isLoading}>
            {isLoading ? 'Creating...' : 'Create Note'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}