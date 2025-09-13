import { useState } from 'react';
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useMyWorkspaces, useCreateWorkspace } from '@/hooks/useWorkspaces';
import { useShareProject, useSearchUsers, useInviteToWorkspace, useMakeProjectPersonal } from '@/hooks/useShareProject';
import { Share2, Search, UserPlus, User, Plus, Palette } from 'lucide-react';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { Separator } from '@/components/ui/separator';

interface ShareProjectDialogProps {
  projectId: string;
  projectTitle: string;
  currentWorkspaceId?: string | null;
  children?: React.ReactNode;
}

export function ShareProjectDialog({ projectId, projectTitle, currentWorkspaceId, children }: ShareProjectDialogProps) {
  const [selectedWorkspace, setSelectedWorkspace] = useState<string>('');
  const [open, setOpen] = useState(false);
  const [userSearch, setUserSearch] = useState('');
  const [selectedRole, setSelectedRole] = useState<string>('editor');
  const [showCreateWorkspace, setShowCreateWorkspace] = useState(false);
  const [newWorkspaceName, setNewWorkspaceName] = useState('');
  const [newWorkspaceColor, setNewWorkspaceColor] = useState('#6b7280');
  
  const { data: workspaces = [] } = useMyWorkspaces('shared');
  const shareProject = useShareProject();
  const makePersonal = useMakeProjectPersonal();
  const createWorkspace = useCreateWorkspace();
  const { data: searchResults = [], mutate: searchUsers, isPending: isSearching } = useSearchUsers();
  const inviteToWorkspace = useInviteToWorkspace();
  const { toast } = useToast();
  
  // Filter out current workspace from options
  const availableWorkspaces = workspaces.filter(w => w.id !== currentWorkspaceId);

  const handleShare = async () => {
    try {
      if (selectedWorkspace === 'personal') {
        // Make project personal
        await makePersonal.mutateAsync({ projectId });
      } else if (selectedWorkspace === 'create-new') {
        // Create new workspace first
        if (!newWorkspaceName.trim()) {
          toast({
            title: 'Workspace name required',
            description: 'Please enter a name for the new workspace',
            variant: 'destructive'
          });
          return;
        }
        
        const workspaceId = await createWorkspace.mutateAsync({
          name: newWorkspaceName.trim(),
          color: newWorkspaceColor,
          workspaceType: 'shared'
        });
        
        // Then move project to new workspace
        await shareProject.mutateAsync({
          projectId,
          workspaceId,
        });
      } else if (selectedWorkspace) {
        // Move to selected workspace
        await shareProject.mutateAsync({
          projectId,
          workspaceId: selectedWorkspace,
        });
      }
      
      setSelectedWorkspace('');
      setOpen(false);
    } catch (error) {
      // Error handling is done in the mutation
    }
  };

  const handleSearch = () => {
    if (userSearch.trim().length > 2) {
      searchUsers({ username: userSearch.trim() });
    }
  };

  const handleInviteUser = async (userId: string, username: string) => {
    const targetWorkspaceId = selectedWorkspace === 'create-new' ? 'new-workspace' : selectedWorkspace;
    
    if (!targetWorkspaceId || targetWorkspaceId === 'personal') {
      toast({
        title: 'Select a workspace first',
        description: 'Please select a workspace before inviting users',
        variant: 'destructive'
      });
      return;
    }

    if (selectedWorkspace === 'create-new') {
      toast({
        title: 'Create workspace first',
        description: 'Complete the project move to create the workspace, then invite users from the workspace settings',
        variant: 'destructive'
      });
      return;
    }

    try {
      await inviteToWorkspace.mutateAsync({
        workspaceId: targetWorkspaceId,
        userId,
        role: selectedRole as 'editor' | 'admin'
      });
      
      toast({
        title: 'User invited successfully',
        description: `${username} has been invited to the workspace`
      });
    } catch (error) {
      // Error handling is done in the mutation
    }
  };

  const handleOpenChange = (newOpen: boolean) => {
    if (!newOpen) {
      setSelectedWorkspace('');
      setUserSearch('');
      setShowCreateWorkspace(false);
      setNewWorkspaceName('');
      setNewWorkspaceColor('#6b7280');
    }
    setOpen(newOpen);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        {children || (
          <Button variant="outline" size="sm" className="flex items-center gap-2">
            <Share2 className="h-4 w-4" />
            Share Project
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>Move Project</DialogTitle>
          <DialogDescription>
            Move "{projectTitle}" to a different workspace or make it personal.
            {selectedWorkspace && selectedWorkspace !== 'personal' && (
              <span className="block mt-1 text-sm text-muted-foreground">
                This converts your personal project into a shared workspace project.
              </span>
            )}
          </DialogDescription>
        </DialogHeader>
        
        <div className="grid gap-6 py-4">
          <div className="space-y-2">
            <Label>Move to</Label>
            <Select value={selectedWorkspace} onValueChange={setSelectedWorkspace}>
              <SelectTrigger>
                <SelectValue placeholder="Choose destination..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="personal">
                  <div className="flex items-center gap-2">
                    <User className="w-3 h-3" />
                    Personal Project
                  </div>
                </SelectItem>
                <SelectItem value="create-new">
                  <div className="flex items-center gap-2">
                    <Plus className="w-3 h-3" />
                    Create New Workspace
                  </div>
                </SelectItem>
                {availableWorkspaces.length > 0 && (
                  <>
                    <Separator className="my-1" />
                    {availableWorkspaces.map((workspace) => (
                      <SelectItem key={workspace.id} value={workspace.id}>
                        <div className="flex items-center gap-2">
                          <div
                            className="w-3 h-3 rounded-full"
                            style={{ backgroundColor: workspace.color || '#6b7280' }}
                          />
                          {workspace.name}
                        </div>
                      </SelectItem>
                    ))}
                  </>
                )}
              </SelectContent>
            </Select>
            {availableWorkspaces.length === 0 && !currentWorkspaceId && (
              <p className="text-sm text-muted-foreground">
                No workspaces available. Create a workspace to move projects to workspaces.
              </p>
            )}
          </div>

          {/* Create New Workspace Form */}
          {selectedWorkspace === 'create-new' && (
            <div className="space-y-4 border rounded-lg p-4 bg-muted/50">
              <div className="flex items-center gap-2">
                <Plus className="h-4 w-4" />
                <h4 className="font-medium">Create New Workspace</h4>
              </div>
              
              <div className="space-y-3">
                <div className="space-y-2">
                  <Label htmlFor="workspace-name">Workspace Name</Label>
                  <Input
                    id="workspace-name"
                    placeholder="Enter workspace name..."
                    value={newWorkspaceName}
                    onChange={(e) => setNewWorkspaceName(e.target.value)}
                  />
                </div>
                
                <div className="space-y-2">
                  <Label htmlFor="workspace-color">Color</Label>
                  <div className="flex items-center gap-2">
                    <Input
                      id="workspace-color"
                      type="color"
                      value={newWorkspaceColor}
                      onChange={(e) => setNewWorkspaceColor(e.target.value)}
                      className="w-12 h-8 p-1 rounded cursor-pointer"
                    />
                    <Palette className="h-4 w-4 text-muted-foreground" />
                    <span className="text-sm text-muted-foreground">Choose a color theme</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {selectedWorkspace && selectedWorkspace !== 'personal' && selectedWorkspace !== 'create-new' && (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>Invite Collaborators</Label>
                <div className="flex gap-2">
                  <Input
                    placeholder="Search by username..."
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                  />
                  <Select value={selectedRole} onValueChange={setSelectedRole}>
                    <SelectTrigger className="w-32">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="editor">Editor</SelectItem>
                      <SelectItem value="admin">Admin</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button 
                    variant="outline" 
                    size="sm"
                    onClick={handleSearch}
                    disabled={isSearching || userSearch.length < 3}
                  >
                    <Search className="h-4 w-4" />
                  </Button>
                </div>
              </div>

              {searchResults.length > 0 && (
                <div className="space-y-2">
                  <Label>Search Results</Label>
                  <div className="max-h-40 overflow-y-auto space-y-2">
                    {searchResults.map((user) => (
                      <div key={user.user_id} className="flex items-center justify-between p-2 rounded-md border">
                        <div className="flex items-center gap-2">
                          <Avatar className="h-8 w-8">
                            <AvatarFallback>
                              {user.username?.charAt(0).toUpperCase() || 'U'}
                            </AvatarFallback>
                          </Avatar>
                          <div>
                            <p className="text-sm font-medium">@{user.username}</p>
                            {user.full_name && (
                              <p className="text-xs text-muted-foreground">{user.full_name}</p>
                            )}
                          </div>
                        </div>
                        <Button
                          size="sm"
                          onClick={() => handleInviteUser(user.user_id, user.username)}
                          disabled={inviteToWorkspace.isPending}
                          className="flex items-center gap-1"
                        >
                          <UserPlus className="h-3 w-3" />
                          Invite
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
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
            onClick={handleShare}
            disabled={!selectedWorkspace || shareProject.isPending || makePersonal.isPending || createWorkspace.isPending}
          >
            {(shareProject.isPending || makePersonal.isPending || createWorkspace.isPending) ? 'Moving...' : 'Move Project'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}