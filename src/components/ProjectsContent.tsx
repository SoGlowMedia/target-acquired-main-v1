import { Bot, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ProjectCard } from '@/components/ProjectCard';
import { DndContext, closestCenter, DragEndEvent } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { Project } from '@/hooks/useProjectTree';

interface ProjectsContentProps {
  projects: Project[] | undefined;
  loading: boolean;
  error: any;
  sortedProjects: Project[];
  handleDragEnd: (event: DragEndEvent) => void;
  handleAddMilestone: (projectId: string) => void;
  handleAddChecklistItem: (milestoneId: string, milestoneName: string) => void;
  openAIPlannerForProject: (projectId: string) => void;
  openAIPlannerNew: () => void;
  setShowCreateDialog: (show: boolean) => void;
  sensors: any;
  emptyStateTitle: string;
  emptyStateDescription: string;
}

export function ProjectsContent({
  projects,
  loading,
  error,
  sortedProjects,
  handleDragEnd,
  handleAddMilestone,
  handleAddChecklistItem,
  openAIPlannerForProject,
  openAIPlannerNew,
  setShowCreateDialog,
  sensors,
  emptyStateTitle,
  emptyStateDescription,
}: ProjectsContentProps) {
  if (loading) {
    return (
      <div className="space-y-6">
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
    );
  }

  if (error) {
    return (
      <div className="text-center py-12">
        <div className="text-center space-y-4">
          <h2 className="text-2xl font-bold text-destructive">Error</h2>
          <p className="text-muted-foreground">Failed to load projects: {error.message}</p>
          <Button onClick={() => window.location.reload()}>Retry</Button>
        </div>
      </div>
    );
  }

  if (!projects || projects.length === 0) {
    return (
      <div className="text-center py-12">
        <div className="max-w-md mx-auto space-y-6">
          <div className="w-24 h-24 mx-auto rounded-full bg-muted/20 flex items-center justify-center">
            <Plus className="h-12 w-12 text-muted-foreground/50" />
          </div>
          <div className="space-y-2">
            <h2 className="text-xl font-semibold">{emptyStateTitle}</h2>
            <p className="text-muted-foreground text-sm">
              {emptyStateDescription}
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Button 
              className="flex items-center gap-2"
              onClick={openAIPlannerNew}
            >
              <Bot className="h-4 w-4" />
              Start with AI
            </Button>
            <Button 
              variant="outline"
              className="flex items-center gap-2"
              onClick={() => setShowCreateDialog(true)}
            >
              <Plus className="h-4 w-4" />
              Create Manually
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={handleDragEnd}
    >
      <SortableContext items={sortedProjects.map(p => p.id)} strategy={verticalListSortingStrategy}>
        {sortedProjects.map((project) => (
          <ProjectCard
            key={project.id}
            project={project}
            onAddMilestone={() => handleAddMilestone(project.id)}
            onAddChecklistItem={handleAddChecklistItem}
            onPlanWithAI={() => openAIPlannerForProject(project.id)}
          />
        ))}
      </SortableContext>
    </DndContext>
  );
}