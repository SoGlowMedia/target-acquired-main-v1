import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Progress } from '@/components/ui/progress';
import { 
  ChevronDown, 
  ChevronRight, 
  FolderOpen, 
  Target, 
  CheckSquare,
  Square,
  Clock,
  Calendar,
  StickyNote,
  Plus
} from 'lucide-react';
import { useProjectTree } from '@/hooks/useProjectTree';
import { useRealtimeSync } from '@/hooks/useRealtimeSync';
import { CreateNoteDialog } from '@/components/CreateNoteDialog';
import { format } from 'date-fns';

interface ProjectNotesTreeProps {
  selectedProjectId?: string;
  onCreateNote?: (context: { projectId?: string; milestoneId?: string; checklistItemId?: string }) => void;
}

export function ProjectNotesTree({ selectedProjectId, onCreateNote }: ProjectNotesTreeProps) {
  const [expandedProjects, setExpandedProjects] = useState<Set<string>>(new Set());
  const [expandedMilestones, setExpandedMilestones] = useState<Set<string>>(new Set());
  const [showCreateNote, setShowCreateNote] = useState(false);
  const [noteContext, setNoteContext] = useState<{ projectId?: string; milestoneId?: string; checklistItemId?: string }>({});

  const { data: projects = [], loading } = useProjectTree();
  
  // Enable real-time sync
  useRealtimeSync();

  // Filter projects if selectedProjectId is provided
  const filteredProjects = selectedProjectId 
    ? projects.filter(p => p.id === selectedProjectId)
    : projects;

  const toggleProject = (projectId: string) => {
    const newExpanded = new Set(expandedProjects);
    if (newExpanded.has(projectId)) {
      newExpanded.delete(projectId);
    } else {
      newExpanded.add(projectId);
    }
    setExpandedProjects(newExpanded);
  };

  const toggleMilestone = (milestoneId: string) => {
    const newExpanded = new Set(expandedMilestones);
    if (newExpanded.has(milestoneId)) {
      newExpanded.delete(milestoneId);
    } else {
      newExpanded.add(milestoneId);
    }
    setExpandedMilestones(newExpanded);
  };

  const calculateProgress = (milestones: any[]) => {
    const totalTasks = milestones.reduce((acc, m) => acc + m.checklist.length, 0);
    const completedTasks = milestones.reduce((acc, m) => 
      acc + m.checklist.filter((item: any) => item.status === 'done').length, 0
    );
    return totalTasks > 0 ? (completedTasks / totalTasks) * 100 : 0;
  };

  const getMilestoneProgress = (checklist: any[]) => {
    const completed = checklist.filter(item => item.status === 'done').length;
    return checklist.length > 0 ? (completed / checklist.length) * 100 : 0;
  };

  const handleCreateNote = (context: { projectId?: string; milestoneId?: string; checklistItemId?: string }) => {
    setNoteContext(context);
    setShowCreateNote(true);
    onCreateNote?.(context);
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'done':
        return <CheckSquare className="h-4 w-4 text-success" />;
      case 'doing':
        return <Clock className="h-4 w-4 text-warning" />;
      default:
        return <Square className="h-4 w-4 text-muted-foreground" />;
    }
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'high':
        return 'destructive';
      case 'medium':
        return 'default';
      case 'low':
        return 'secondary';
      default:
        return 'secondary';
    }
  };

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <div className="h-6 bg-muted rounded w-1/3 animate-pulse"></div>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="h-16 bg-muted rounded animate-pulse"></div>
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  if (filteredProjects.length === 0) {
    return (
      <Card>
        <CardContent className="text-center py-8">
          <FolderOpen className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
          <p className="text-muted-foreground">
            {selectedProjectId ? 'Project not found' : 'No projects found'}
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {filteredProjects.map(project => {
        const isExpanded = expandedProjects.has(project.id);
        const progress = calculateProgress(project.milestones);

        return (
          <Card key={project.id}>
            <Collapsible open={isExpanded} onOpenChange={() => toggleProject(project.id)}>
              <CollapsibleTrigger asChild>
                <CardHeader className="pb-3 cursor-pointer hover:bg-muted/50 transition-colors">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      {isExpanded ? (
                        <ChevronDown className="h-4 w-4 flex-shrink-0" />
                      ) : (
                        <ChevronRight className="h-4 w-4 flex-shrink-0" />
                      )}
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <div 
                          className="w-3 h-3 rounded-full flex-shrink-0" 
                          style={{ backgroundColor: project.color || '#64748b' }}
                        />
                        <CardTitle className="text-lg truncate">{project.title}</CardTitle>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0 sm:ml-0 ml-7">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleCreateNote({ projectId: project.id });
                        }}
                      >
                        <StickyNote className="h-4 w-4" />
                      </Button>
                      <Badge variant="outline" className="text-xs">
                        {project.milestones.length} milestone{project.milestones.length !== 1 ? 's' : ''}
                      </Badge>
                    </div>
                  </div>
                  
                  <div className="flex items-center gap-4 text-sm text-muted-foreground sm:ml-7 ml-7">
                    <Progress value={progress} className="w-32 h-2" />
                    <span className="whitespace-nowrap">{Math.round(progress)}% complete</span>
                    {project.due_date && (
                      <div className="flex items-center gap-1 whitespace-nowrap">
                        <Calendar className="h-3 w-3" />
                        <span>Due {format(new Date(project.due_date), 'MMM d')}</span>
                      </div>
                    )}
                  </div>
                </CardHeader>
              </CollapsibleTrigger>

              <CollapsibleContent>
                <CardContent className="pt-0">
                  <div className="ml-7 space-y-3">
                    {project.milestones.map(milestone => {
                      const isMilestoneExpanded = expandedMilestones.has(milestone.id);
                      const milestoneProgress = getMilestoneProgress(milestone.checklist);
                      
                      return (
                        <div key={milestone.id} className="border-l-2 border-muted pl-4">
                          <Collapsible 
                            open={isMilestoneExpanded} 
                            onOpenChange={() => toggleMilestone(milestone.id)}
                          >
                            <CollapsibleTrigger asChild>
                              <div className="flex flex-col xs:flex-row xs:items-center xs:justify-between gap-2 p-2 rounded-lg hover:bg-muted/50 cursor-pointer">
                                <div className="flex items-center gap-2 min-w-0 flex-1">
                                  {isMilestoneExpanded ? (
                                    <ChevronDown className="h-3 w-3 flex-shrink-0" />
                                  ) : (
                                    <ChevronRight className="h-3 w-3 flex-shrink-0" />
                                  )}
                                  <Target className="h-4 w-4 text-primary flex-shrink-0" />
                                  <span className="font-medium truncate">{milestone.title}</span>
                                </div>
                                <div className="flex items-center gap-2 flex-shrink-0 xs:ml-0 ml-5">
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleCreateNote({ 
                                        projectId: project.id, 
                                        milestoneId: milestone.id 
                                      });
                                    }}
                                  >
                                    <StickyNote className="h-3 w-3" />
                                  </Button>
                                  <Badge variant="outline" className="text-xs whitespace-nowrap">
                                    {milestone.checklist.length} task{milestone.checklist.length !== 1 ? 's' : ''}
                                  </Badge>
                                </div>
                              </div>
                            </CollapsibleTrigger>

                            <div className="flex items-center gap-4 text-xs text-muted-foreground ml-5 mb-2">
                              <Progress value={milestoneProgress} className="w-24 h-1" />
                              <span>{Math.round(milestoneProgress)}% complete</span>
                              {milestone.due_date && (
                                <div className="flex items-center gap-1">
                                  <Calendar className="h-2 w-2" />
                                  <span>Due {format(new Date(milestone.due_date), 'MMM d')}</span>
                                </div>
                              )}
                            </div>

                            <CollapsibleContent>
                              <div className="ml-5 space-y-1">
                                {milestone.checklist.map(task => (
                                  <div 
                                    key={task.id} 
                                    className="flex items-center justify-between p-2 rounded hover:bg-muted/30 text-sm"
                                  >
                                    <div className="flex items-center gap-2 flex-1">
                                      {getStatusIcon(task.status)}
                                      <span className={task.status === 'done' ? 'line-through text-muted-foreground' : ''}>
                                        {task.title}
                                      </span>
                                      {task.priority && (
                                        <Badge variant={getPriorityColor(task.priority)} className="text-xs">
                                          {task.priority}
                                        </Badge>
                                      )}
                                    </div>
                                    <div className="flex items-center gap-2">
                                      {task.est_minutes && (
                                        <span className="text-xs text-muted-foreground">
                                          {task.est_minutes}m
                                        </span>
                                      )}
                                      <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => handleCreateNote({ 
                                          projectId: project.id, 
                                          milestoneId: milestone.id,
                                          checklistItemId: task.id 
                                        })}
                                      >
                                        <Plus className="h-3 w-3" />
                                      </Button>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </CollapsibleContent>
                          </Collapsible>
                        </div>
                      );
                    })}
                  </div>
                </CardContent>
              </CollapsibleContent>
            </Collapsible>
          </Card>
        );
      })}

      <CreateNoteDialog 
        open={showCreateNote} 
        onOpenChange={setShowCreateNote}
        initialContext={noteContext}
      />
    </div>
  );
}