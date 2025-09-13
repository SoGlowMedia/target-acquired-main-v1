import { Check, ChevronsUpDown, Plus, Users, Settings } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/ui/command';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { Badge } from '@/components/ui/badge';
import { useState, useEffect } from 'react';
import { useMyWorkspaces } from '@/hooks/useWorkspaces';
import { useWorkspaceContext } from '@/contexts/WorkspaceContext';
import { WorkspaceCreateDialog } from './WorkspaceCreateDialog';
import { WorkspaceSettings } from './WorkspaceSettings';

interface WorkspaceSwitcherProps {
  workspaceType?: 'personal' | 'shared';
}

export function WorkspaceSwitcher({ workspaceType = 'shared' }: WorkspaceSwitcherProps) {
  const [open, setOpen] = useState(false);
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const { currentWorkspace, setCurrentWorkspace } = useWorkspaceContext();
  const { data: workspaces = [], loading } = useMyWorkspaces(workspaceType);

  const currentWorkspaceData = workspaces.find(w => w.id === currentWorkspace);
  
  // Reset to personal workspace if current workspace no longer exists
  useEffect(() => {
    if (currentWorkspace !== 'personal' && !loading && workspaces.length >= 0) {
      const workspaceExists = workspaces.some(w => w.id === currentWorkspace);
      if (!workspaceExists) {
        setCurrentWorkspace('personal');
        // Clear the workspace URL parameter
        const url = new URL(window.location.href);
        url.searchParams.delete('workspace');
        window.history.replaceState({}, '', url.toString());
      }
    }
  }, [currentWorkspace, workspaces, loading, setCurrentWorkspace]);
  
  const handleWorkspaceSelect = (workspaceId: string) => {
    setCurrentWorkspace(workspaceId);
    
    // Update URL without page reload
    const url = new URL(window.location.href);
    if (workspaceId === 'personal') {
      url.searchParams.delete('workspace');
    } else {
      url.searchParams.set('workspace', workspaceId);
    }
    window.history.replaceState({}, '', url.toString());
    
    setOpen(false);
  };

  if (loading) {
    return (
      <div className="flex items-center space-x-2">
        <div className="w-6 h-6 bg-muted animate-pulse rounded" />
        <div className="w-24 h-4 bg-muted animate-pulse rounded" />
      </div>
    );
  }

  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            role="combobox"
            aria-expanded={open}
            className="w-[320px] justify-between px-4 py-2 h-12"
          >
            <div className="flex items-center space-x-3">
              {currentWorkspace === 'personal' ? (
                <>
                  <div className="w-5 h-5 rounded-md bg-primary" />
                  <span className="font-medium">
                    {workspaceType === 'personal' ? 'All Personal Workspaces' : 'All Shared Workspaces'}
                  </span>
                </>
              ) : currentWorkspaceData ? (
                <>
                  <div 
                    className="w-5 h-5 rounded-md" 
                    style={{ backgroundColor: currentWorkspaceData.color || '#3B82F6' }}
                  />
                  <span className="font-medium truncate">{currentWorkspaceData.name}</span>
                </>
              ) : (
                <span className="font-medium">Select workspace...</span>
              )}
            </div>
            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[320px] p-0">
          <Command>
            <CommandList>
              <CommandGroup>
                <CommandItem
                  value="personal"
                  onSelect={() => handleWorkspaceSelect('personal')}
                  className="px-4 py-3"
                >
                  <div className="flex items-center space-x-3 flex-1">
                    <div className="w-5 h-5 rounded-md bg-primary" />
                    <span className="font-medium">
                      {workspaceType === 'personal' ? 'All Personal Workspaces' : 'All Shared Workspaces'}
                    </span>
                  </div>
                  <Check
                    className={`ml-2 h-4 w-4 ${
                      currentWorkspace === 'personal' ? 'opacity-100' : 'opacity-0'
                    }`}
                  />
                </CommandItem>
              </CommandGroup>
              
              {workspaces.length > 0 && (
                <>
                  <CommandSeparator />
                  <CommandGroup>
                    {workspaces.map((workspace) => (
                      <CommandItem
                        key={workspace.id}
                        value={workspace.id}
                        onSelect={() => handleWorkspaceSelect(workspace.id)}
                        className="px-4 py-3"
                      >
                        <div className="flex items-center justify-between w-full">
                          <div className="flex items-center space-x-3 flex-1 min-w-0">
                            <div 
                              className="w-5 h-5 rounded-md flex-shrink-0" 
                              style={{ backgroundColor: workspace.color || '#3B82F6' }}
                            />
                            <span className="font-medium truncate">{workspace.name}</span>
                          </div>
                          <div className="flex items-center space-x-2 ml-3">
                            {workspaceType === 'shared' && (
                              <>
                                <Badge variant="secondary" className="text-xs font-normal">
                                  {workspace.role}
                                </Badge>
                                <div className="flex items-center text-xs text-muted-foreground">
                                  <Users className="w-3 h-3 mr-1" />
                                  {workspace.member_count}
                                </div>
                                 {(workspace.role === 'owner' || workspace.role === 'admin') && (
                                    <WorkspaceSettings
                                      workspaceId={workspace.id}
                                      workspaceName={workspace.name}
                                      workspaceColor={workspace.color}
                                      workspaceType={workspace.workspace_type}
                                    >
                                     <Button
                                       variant="ghost"
                                       size="sm"
                                       className="h-6 w-6 p-0 hover:bg-muted/50"
                                       onClick={(e) => e.stopPropagation()}
                                     >
                                       <Settings className="h-3 w-3" />
                                     </Button>
                                   </WorkspaceSettings>
                                 )}
                              </>
                            )}
                            <Check
                              className={`h-4 w-4 ${
                                currentWorkspace === workspace.id ? 'opacity-100' : 'opacity-0'
                              }`}
                            />
                          </div>
                        </div>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                </>
              )}
              
              <CommandSeparator />
              <CommandGroup>
                <CommandItem 
                  onSelect={() => {
                    setOpen(false);
                    setShowCreateDialog(true);
                  }}
                  className="px-4 py-3"
                >
                  <Plus className="mr-3 h-4 w-4" />
                  <span className="font-medium">Create {workspaceType === 'personal' ? 'Personal' : 'Shared'} Workspace</span>
                </CommandItem>
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>

      <WorkspaceCreateDialog 
        open={showCreateDialog}
        onOpenChange={setShowCreateDialog}
        workspaceType={workspaceType}
      />
    </>
  );
}