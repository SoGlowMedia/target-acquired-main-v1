import React, { createContext, useContext, useState, useEffect } from 'react';

export type WorkspaceContextType = 'personal' | string; // 'personal' or workspace id

interface WorkspaceContextValue {
  currentWorkspace: WorkspaceContextType;
  setCurrentWorkspace: (workspace: WorkspaceContextType) => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | undefined>(undefined);

const WORKSPACE_STORAGE_KEY = 'current-workspace';

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [currentWorkspace, setCurrentWorkspaceState] = useState<WorkspaceContextType>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem(WORKSPACE_STORAGE_KEY) || 'personal';
    }
    return 'personal';
  });

  const setCurrentWorkspace = (workspace: WorkspaceContextType) => {
    setCurrentWorkspaceState(workspace);
    localStorage.setItem(WORKSPACE_STORAGE_KEY, workspace);
  };

  // Sync with URL params if present
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const workspaceParam = params.get('workspace');
    if (workspaceParam && workspaceParam !== currentWorkspace) {
      setCurrentWorkspace(workspaceParam);
    }
  }, [currentWorkspace]);

  return (
    <WorkspaceContext.Provider value={{ currentWorkspace, setCurrentWorkspace }}>
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspaceContext() {
  const context = useContext(WorkspaceContext);
  if (context === undefined) {
    throw new Error('useWorkspaceContext must be used within a WorkspaceProvider');
  }
  return context;
}