import { useState, useEffect, useRef } from 'react';
import { Play, Plus, Bot, FolderOpen, TrendingUp, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { TaskPickerModal } from '@/components/TaskPickerModal';
import { ProjectCreateDialog } from '@/components/ProjectCreateDialog';
import { MilestoneCreateDialog } from '@/components/MilestoneCreateDialog';
import { ChecklistItemCreateDialog } from '@/components/ChecklistItemCreateDialog';
import { AIPlannerModal } from '@/components/AIPlannerModal';
import { EstimateAdjustmentsDialog } from '@/components/EstimateAdjustmentsDialog';
import { WorkspaceSwitcher } from '@/components/WorkspaceSwitcher';
import { ProjectsContent } from '@/components/ProjectsContent';
import { PageHeader } from '@/components/ui/page-header';
import { TrialBanner } from '@/components/TrialBanner';
import { useProjectTree } from '@/hooks/useProjectTree';
import { useTasksWithPerformance } from '@/hooks/useTasksWithPerformance';
import { useTimer } from '@/hooks/useTimer';
import { useAuth } from '@/contexts/AuthProvider';
import { useWorkspaceContext } from '@/contexts/WorkspaceContext';
import { useMyWorkspaces } from '@/hooks/useWorkspaces';
import { useToast } from '@/hooks/use-toast';
import { TaskRow } from '@/hooks/useTasks';
import { Link } from 'react-router-dom';
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors, DragEndEvent } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { sortItems, updateOrderIndices, resetToAutoOrder } from '@/lib/sortUtils';
import { useUpdateProjectOrder } from '@/hooks/useProjectMutations';
import { useBatchUpdatePriorities } from '@/hooks/useBatchUpdatePriorities';

export default function Projects() {
  const [showTaskPicker, setShowTaskPicker] = useState(false);
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [showMilestoneDialog, setShowMilestoneDialog] = useState(false);
  const [showChecklistDialog, setShowChecklistDialog] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [selectedMilestoneId, setSelectedMilestoneId] = useState<string | null>(null);
  const [selectedMilestoneName, setSelectedMilestoneName] = useState<string>('');
  const [showAIPlanner, setShowAIPlanner] = useState(false);
  const [aiPlannerMode, setAIPlannerMode] = useState<'new' | 'update'>('new');
  const [aiPlannerProjectId, setAIPlannerProjectId] = useState<string | null>(null);
  const [showEstimateAdjustments, setShowEstimateAdjustments] = useState(false);
  const [activeTab, setActiveTab] = useState<'personal' | 'shared'>('personal');
  
  const { currentWorkspace, setCurrentWorkspace } = useWorkspaceContext();
  
  // Get workspaces based on current tab
  const { data: workspaces = [] } = useMyWorkspaces(activeTab === 'personal' ? 'personal' : 'shared');
  
  // Determine what to filter by based on active tab and current workspace
  let workspaceFilter: string | 'personal' | 'all-workspaces';
  let workspaceType: 'personal' | 'shared' | undefined;
  
  if (activeTab === 'personal') {
    if (currentWorkspace === 'personal' || !workspaces.find(w => w.id === currentWorkspace)) {
      workspaceFilter = 'all-workspaces'; // Show all personal workspace projects
    } else {
      workspaceFilter = currentWorkspace; // Show specific personal workspace
    }
    workspaceType = 'personal';
  } else {
    if (currentWorkspace === 'personal' || !workspaces.find(w => w.id === currentWorkspace)) {
      workspaceFilter = 'all-workspaces'; // Show all shared workspace projects
    } else {
      workspaceFilter = currentWorkspace; // Show specific shared workspace
    }
    workspaceType = 'shared';
  }
  
  const { data: projects, loading, error } = useProjectTree(workspaceFilter, workspaceType);
  const { data: allTasks = [] } = useTasksWithPerformance();
  const { startSession } = useTimer();
  const { signedIn } = useAuth();
  const { toast } = useToast();
  const updateProjectOrder = useUpdateProjectOrder();
  const batchUpdatePriorities = useBatchUpdatePriorities();
  
  // Auto-update priorities on mount and tab focus
  const hasRunRef = useRef(false);
  const lastRunTimestampRef = useRef<number>(0);
  
  useEffect(() => {
    if (!signedIn) return;
    
    // Only run once after sign-in
    if (!hasRunRef.current) {
      console.log('Auto-updating task priorities on page load');
      batchUpdatePriorities.mutate({ silent: true });
      hasRunRef.current = true;
      lastRunTimestampRef.current = Date.now();
    }
    
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        // Throttle visibility updates - only run if not pending and last run was more than 2 minutes ago
        const now = Date.now();
        const twoMinutes = 2 * 60 * 1000;
        
        if (batchUpdatePriorities.isPending || (now - lastRunTimestampRef.current) < twoMinutes) {
          return;
        }
        
        console.log('Auto-updating task priorities on tab focus');
        batchUpdatePriorities.mutate({ silent: true });
        lastRunTimestampRef.current = now;
      }
    };
    
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [signedIn]); // Removed batchUpdatePriorities from dependencies

  // Sync URL parameters with tabs and handle openAIPlanner param
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tab = params.get('tab');
    const openAIPlanner = params.get('openAIPlanner');
    
    if (tab === 'shared' || tab === 'personal') {
      setActiveTab(tab);
    }
    
    if (openAIPlanner === 'true' && signedIn) {
      setShowAIPlanner(true);
      setAIPlannerMode('new');
      setAIPlannerProjectId(null);
      // Clear the parameter to prevent reopening
      params.delete('openAIPlanner');
      const newUrl = `${window.location.pathname}${params.toString() ? '?' + params.toString() : ''}`;
      window.history.replaceState({}, '', newUrl);
    }
  }, [signedIn]);
  
  const handleTabChange = (tab: string) => {
    setActiveTab(tab as 'personal' | 'shared');
    const url = new URL(window.location.href);
    url.searchParams.set('tab', tab);
    window.history.replaceState({}, '', url.toString());
  };
  
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    })
  );
  
  const sortedProjects = projects ? sortItems(projects) : [];
  const hasManualProjectOrder = sortedProjects.some(p => (p.order_index ?? null) !== null && p.order_index !== 0);

  const handleResetProjectOrder = () => {
    if (!sortedProjects.length) return;
    
    const resetUpdates = resetToAutoOrder(sortedProjects);
    updateProjectOrder.mutate({ orderUpdates: resetUpdates });
    toast({ 
      title: 'Reset to automatic ordering',
      description: 'Projects will now sort by due date and creation time'
    });
  };
  
  if (!signedIn) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center space-y-4">
          <h1 className="text-2xl font-bold">Projects Dashboard</h1>
          <p className="text-muted-foreground">Please sign in to view your projects</p>
          <Link to="/auth">
            <Button>Sign In</Button>
          </Link>
        </div>
      </div>
    );
  }
  
  const handleAddMilestone = (projectId: string) => {
    setSelectedProjectId(projectId);
    setShowMilestoneDialog(true);
  };

  const handleAddChecklistItem = (milestoneId: string, milestoneName: string) => {
    setSelectedMilestoneId(milestoneId);
    setSelectedMilestoneName(milestoneName);
    setShowChecklistDialog(true);
  };

  const openAIPlannerNew = () => {
    // Guard rail: prevent creating projects in "All Shared Workspaces" state
    if (activeTab === 'shared' && currentWorkspace === 'personal') {
      toast({
        title: 'Select a Shared Workspace',
        description: 'Please select a specific shared workspace before creating a new project.',
        variant: 'destructive'
      });
      return;
    }
    
    setAIPlannerMode('new');
    setAIPlannerProjectId(null);
    setShowAIPlanner(true);
  };

  const openAIPlannerForProject = (projectId: string) => {
    setAIPlannerMode('update');
    setAIPlannerProjectId(projectId);
    setShowAIPlanner(true);
  };

  const handlePlanApplied = () => {
    setShowAIPlanner(false);
    // Trigger refetch of project tree data
    window.location.reload(); // Simple solution for now
  };
  
  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    
    if (!over || !sortedProjects) return;
    
    if (active.id !== over.id) {
      const { orderUpdates } = updateOrderIndices(
        sortedProjects,
        active.id as string,
        over.id as string
      );
      
      updateProjectOrder.mutate({ orderUpdates });
    }
  };
  
  const handleTaskSelect = async (taskRow: TaskRow) => {
    if (!taskRow.project_id || !taskRow.checklist_id) {
      toast({
        title: 'Invalid task',
        description: 'This item must belong to a project and milestone',
        variant: 'destructive'
      });
      return;
    }
    
    try {
      await startSession(
        taskRow.project_id,
        taskRow.milestone_id || undefined,
        taskRow.checklist_id,
        'work'
      );
      
      toast({
        title: "Timer started! 🍅",
        description: `Working on: ${taskRow.task_title}`,
      });
    } catch (error) {
      toast({
        title: 'Failed to start session',
        description: error instanceof Error ? error.message : 'Unknown error',
        variant: 'destructive'
      });
    }
  };
  
  if (loading) {
    return (
      <div className="container max-w-6xl mx-auto px-4 py-8">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-3xl font-bold">Projects Dashboard</h1>
            <p className="text-muted-foreground mt-2">
              Manage your projects, milestones, and track your progress
            </p>
          </div>
        </div>
        
        <div className="space-y-6 motion-safe:animate-fade-in">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="rounded-lg border bg-card p-6 shadow-sm">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-6 h-6 rounded-full bg-muted animate-pulse" />
                <div className="h-6 w-48 bg-muted rounded animate-pulse" />
              </div>
              <div className="space-y-3">
                <div className="h-4 w-32 bg-muted rounded animate-pulse" />
                <div className="h-4 w-24 bg-muted rounded animate-pulse" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }
  
  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center space-y-4">
          <h1 className="text-2xl font-bold text-destructive">Error</h1>
          <p className="text-muted-foreground">Failed to load projects: {error.message}</p>
          <Button onClick={() => window.location.reload()}>Retry</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="container max-w-6xl mx-auto px-4 py-8">
      <TrialBanner />
      
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 mb-8">
        <PageHeader 
          icon={FolderOpen}
          title="Projects Dashboard"
          description="Manage your projects, milestones, and track your progress"
        />
        
        <div className="flex flex-col gap-2">
          {/* First row of buttons */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-3">
            <Button
              variant="outline"
              onClick={() => setShowTaskPicker(true)}
              className="flex items-center justify-center gap-2 text-sm"
              size="sm"
            >
              <Play className="h-4 w-4" />
              Start Focus Session
            </Button>

            <Button
              variant="outline"
              onClick={() => batchUpdatePriorities.mutate({})}
              disabled={batchUpdatePriorities.isPending}
              className="flex items-center justify-center gap-2 text-sm"
              size="sm"
            >
              <RefreshCw className={`h-4 w-4 ${batchUpdatePriorities.isPending ? 'animate-spin' : ''}`} />
              Update Priorities
            </Button>

            <Button
              variant="outline"
              onClick={() => setShowEstimateAdjustments(true)}
              className="flex items-center justify-center gap-2 text-sm"
              size="sm"
            >
              <TrendingUp className="h-4 w-4" />
              Estimate Suggestions
            </Button>
            
            {hasManualProjectOrder && (
              <Button
                variant="outline"
                onClick={handleResetProjectOrder}
                className="flex items-center justify-center gap-2 text-sm"
                size="sm"
              >
                Reset Order
              </Button>
            )}
          </div>

          {/* Second row of buttons */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-3">
            <Button
              variant="brand"
              onClick={openAIPlannerNew}
              className="flex items-center justify-center gap-2 text-sm"
              size="sm"
            >
              <Bot className="h-4 w-4" />
              Plan with AI
            </Button>
            
            <Button 
              variant="brand"
              className="flex items-center justify-center gap-2 shadow-primary text-sm"
              size="sm"
              onClick={() => {
                // Guard rail: prevent creating projects in "All Shared Workspaces" state
                if (activeTab === 'shared' && currentWorkspace === 'personal') {
                  toast({
                    title: 'Select a Shared Workspace',
                    description: 'Please select a specific shared workspace before creating a new project.',
                    variant: 'destructive'
                  });
                  return;
                }
                setShowCreateDialog(true);
              }}
            >
              <Plus className="h-4 w-4" />
              New Project
            </Button>
          </div>
        </div>
      </div>
      
      <Tabs value={activeTab} onValueChange={handleTabChange} className="space-y-6">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="personal">Personal Projects</TabsTrigger>
          <TabsTrigger value="shared">Shared Projects</TabsTrigger>
        </TabsList>
        
        <TabsContent value="personal" className="space-y-6 motion-safe:animate-fade-in">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <WorkspaceSwitcher workspaceType="personal" />
              {workspaces.length > 0 && (
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="text-xs">
                    {currentWorkspace !== 'personal' && workspaces.find(w => w.id === currentWorkspace)?.name}
                  </Badge>
                </div>
              )}
            </div>
            <ProjectsContent 
              projects={projects}
              loading={loading}
              error={error}
              sortedProjects={sortedProjects}
              handleDragEnd={handleDragEnd}
              handleAddMilestone={handleAddMilestone}
              handleAddChecklistItem={handleAddChecklistItem}
              openAIPlannerForProject={openAIPlannerForProject}
              openAIPlannerNew={openAIPlannerNew}
              setShowCreateDialog={setShowCreateDialog}
              sensors={sensors}
              emptyStateTitle={workspaces.length === 0 ? "No personal projects yet" : 
                currentWorkspace === 'personal' ? "No unorganized personal projects" : 
                `No projects in ${workspaces.find(w => w.id === currentWorkspace)?.name || 'this workspace'}`}
              emptyStateDescription={workspaces.length === 0 ? 
                "Create your first personal project or organize them into workspaces." :
                currentWorkspace === 'personal' ? 
                "All your personal projects are organized in workspaces. Create a new project or select a workspace above." :
                "Create your first project in this personal workspace."}
            />
          </div>
        </TabsContent>
        
        <TabsContent value="shared" className="space-y-6 motion-safe:animate-fade-in">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <WorkspaceSwitcher workspaceType="shared" />
              {workspaces.length > 0 && (
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="text-xs">
                    {currentWorkspace !== 'personal' && workspaces.find(w => w.id === currentWorkspace)?.name}
                  </Badge>
                </div>
              )}
            </div>
            <ProjectsContent 
              projects={projects}
              loading={loading}
              error={error}
              sortedProjects={sortedProjects}
              handleDragEnd={handleDragEnd}
              handleAddMilestone={handleAddMilestone}
              handleAddChecklistItem={handleAddChecklistItem}
              openAIPlannerForProject={openAIPlannerForProject}
              openAIPlannerNew={openAIPlannerNew}
              setShowCreateDialog={setShowCreateDialog}
              sensors={sensors}
              emptyStateTitle={workspaces.length === 0 ? "No shared workspaces yet" : 
                currentWorkspace === 'personal' ? "No shared projects across workspaces" :
                `No shared projects in ${workspaces.find(w => w.id === currentWorkspace)?.name || 'this workspace'}`}
              emptyStateDescription={workspaces.length === 0 ? 
                "Create or join a workspace to collaborate on shared projects." :
                currentWorkspace === 'personal' ? 
                "Select a workspace above to view and manage shared projects." :
                "Create your first shared project in this workspace to start collaborating with your team."}
            />
          </div>
        </TabsContent>
      </Tabs>
      
      <TaskPickerModal
        open={showTaskPicker}
        onOpenChange={setShowTaskPicker}
        onSelect={handleTaskSelect}
      />
      
      <ProjectCreateDialog 
        open={showCreateDialog} 
        onOpenChange={setShowCreateDialog}
        workspaceType={activeTab}
      />
      
      <MilestoneCreateDialog
        open={showMilestoneDialog}
        onOpenChange={setShowMilestoneDialog}
        projectId={selectedProjectId}
        projectStartDate={selectedProjectId ? projects?.find(p => p.id === selectedProjectId)?.start_date : null}
        projectDueDate={selectedProjectId ? projects?.find(p => p.id === selectedProjectId)?.due_date : null}
      />
      
      <ChecklistItemCreateDialog
        open={showChecklistDialog}
        onOpenChange={setShowChecklistDialog}
        milestoneId={selectedMilestoneId}
        milestoneName={selectedMilestoneName}
      />

      <AIPlannerModal
        open={showAIPlanner}
        onOpenChange={setShowAIPlanner}
        mode={aiPlannerMode}
        projectContext={aiPlannerProjectId ? projects?.find(p => p.id === aiPlannerProjectId) : null}
        onPlanApplied={handlePlanApplied}
        workspaceId={currentWorkspace}
        workspaceType={activeTab}
      />

      <EstimateAdjustmentsDialog
        open={showEstimateAdjustments}
        onOpenChange={setShowEstimateAdjustments}
        tasks={allTasks}
        onSuccess={() => {
          // Trigger refetch of project tree data
          window.location.reload();
        }}
      />
    </div>
  );
}