import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useDeleteWorkspace, useUpdateWorkspace } from '@/hooks/useWorkspaces';
import { Settings, Trash2, Users } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useWorkspaceContext } from '@/contexts/WorkspaceContext';

interface WorkspaceSettingsProps {
  workspaceId: string;
  workspaceName: string;
  workspaceColor?: string | null;
  workspaceType?: 'personal' | 'shared';
  children?: React.ReactNode;
}

export function WorkspaceSettings({ workspaceId, workspaceName, workspaceColor, workspaceType = 'shared', children }: WorkspaceSettingsProps) {
  const [open, setOpen] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [editName, setEditName] = useState(workspaceName);
  const [editColor, setEditColor] = useState(workspaceColor || '#3B82F6');
  
  const navigate = useNavigate();
  const deleteWorkspace = useDeleteWorkspace();
  const updateWorkspace = useUpdateWorkspace();
  const { toast } = useToast();
  const { currentWorkspace, setCurrentWorkspace } = useWorkspaceContext();


  const handleSave = async () => {
    try {
      await updateWorkspace.mutateAsync({ 
        workspaceId, 
        name: editName, 
        color: editColor 
      });
      setOpen(false);
    } catch (error) {
      // Error handling is done in the mutation
    }
  };

  const handleDelete = async () => {
    try {
      await deleteWorkspace.mutateAsync({ workspaceId });
      
      // If we're currently viewing this workspace, switch to personal
      if (currentWorkspace === workspaceId) {
        setCurrentWorkspace('personal');
        window.history.replaceState({}, '', window.location.pathname);
      }
      
      setShowDeleteConfirm(false);
      setOpen(false);
    } catch (error) {
      // Error handling is done in the mutation
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          {children || (
            <Button variant="ghost" size="sm" className="flex items-center gap-2">
              <Settings className="h-4 w-4" />
              Settings
            </Button>
          )}
        </DialogTrigger>
        <DialogContent className="sm:max-w-[600px] max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Workspace Settings</DialogTitle>
            <DialogDescription>
              Manage settings for "{workspaceName}"
            </DialogDescription>
          </DialogHeader>
          
          <div className="py-4 space-y-4">
            <div className="space-y-4">
              <div>
                <Label htmlFor="workspace-name">Workspace Name</Label>
                <Input
                  id="workspace-name"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  placeholder="Enter workspace name"
                />
              </div>
              
              <div>
                <Label htmlFor="workspace-color">Color</Label>
                <div className="flex items-center space-x-2">
                  <Input
                    id="workspace-color"
                    type="color"
                    value={editColor}
                    onChange={(e) => setEditColor(e.target.value)}
                    className="w-16 h-8 p-1 rounded cursor-pointer"
                  />
                  <Input
                    value={editColor}
                    onChange={(e) => setEditColor(e.target.value)}
                    placeholder="#3B82F6"
                  />
                </div>
              </div>
            </div>

            {workspaceType === 'shared' && (
              <div className="space-y-2 pt-4 border-t">
                <h4 className="text-sm font-medium">Member Management</h4>
                <Button
                  variant="outline"
                  onClick={() => {
                    setOpen(false);
                    navigate(`/workspaces/${workspaceId}/members`);
                  }}
                  className="w-full flex items-center gap-2"
                >
                  <Users className="h-4 w-4" />
                  Manage Members
                </Button>
                <p className="text-xs text-muted-foreground">
                  Invite users, manage roles, and view workspace members.
                </p>
              </div>
            )}

            <div className="space-y-2 pt-4 border-t">
              <h4 className="text-sm font-medium text-destructive">Danger Zone</h4>
              <Button
                variant="destructive"
                onClick={() => setShowDeleteConfirm(true)}
                className="w-full flex items-center gap-2"
              >
                <Trash2 className="h-4 w-4" />
                Delete Workspace
              </Button>
              <p className="text-xs text-muted-foreground">
                This action cannot be undone. All projects in this workspace will be deleted.
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button 
              onClick={handleSave}
              disabled={updateWorkspace.isPending || !editName.trim()}
            >
              {updateWorkspace.isPending ? 'Saving...' : 'Save Changes'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Workspace</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete "{workspaceName}"? This action cannot be undone and will permanently delete all projects and data in this workspace.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowDeleteConfirm(false)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleDelete}
              disabled={deleteWorkspace.isPending}
            >
              {deleteWorkspace.isPending ? 'Deleting...' : 'Delete Workspace'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}