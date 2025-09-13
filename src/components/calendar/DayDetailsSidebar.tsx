import { X, Calendar, Clock, CheckCircle2, Circle, Loader2, ExternalLink, ChevronDown, ChevronUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { Progress } from '@/components/ui/progress';
import { DayData } from './ProjectCalendar';
import { formatDateFull, formatTime } from '@/lib/utils';
import { darkenHex } from '@/lib/colors';
import { cn } from '@/lib/utils';
import { useState } from 'react';

interface DayDetailsSidebarProps {
  dayData: DayData | null;
  selectedDate: Date | undefined;
}

export function DayDetailsSidebar({ dayData, selectedDate }: DayDetailsSidebarProps) {
  const [expandedMilestones, setExpandedMilestones] = useState<Set<string>>(new Set());

  const toggleMilestoneExpansion = (milestoneId: string) => {
    setExpandedMilestones(prev => {
      const newSet = new Set(prev);
      if (newSet.has(milestoneId)) {
        newSet.delete(milestoneId);
      } else {
        newSet.add(milestoneId);
      }
      return newSet;
    });
  };

  const formatSelectedDate = (date: Date) => {
    return date.toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'done':
        return <CheckCircle2 className="h-4 w-4 text-success" />;
      case 'doing':
        return <Loader2 className="h-4 w-4 text-warning animate-spin" />;
      default:
        return <Circle className="h-4 w-4 text-muted-foreground" />;
    }
  };

  const getStatusBadgeVariant = (status: string): "default" | "secondary" | "destructive" | "outline" => {
    switch (status) {
      case 'done':
        return 'default';
      case 'doing':
        return 'secondary';
      default:
        return 'outline';
    }
  };

  return (
    <div className="bg-gradient-to-br from-card to-card/50 rounded-xl border shadow-lg sticky top-6 h-[calc(100vh-3rem)] xl:h-[calc(100vh-3rem)] md:h-[50vh] sm:h-[40vh]">
      <div className="flex flex-col h-full">
        {/* Header */}
        <div className="flex items-center gap-3 p-4 xl:p-6 border-b bg-gradient-to-r from-primary/5 to-primary/10 rounded-t-xl flex-shrink-0">
          <div className="bg-primary/10 p-2 rounded-lg">
            <Calendar className="h-4 w-4 xl:h-5 xl:w-5 text-primary" />
          </div>
          <h2 className="font-semibold text-base xl:text-lg">Day Details</h2>
        </div>

        {/* Content */}
        <ScrollArea className="flex-1 min-h-0">
          <div className="p-4 xl:p-6 space-y-4 xl:space-y-6">
            {selectedDate ? (
              <div className="text-center space-y-2">
                <h3 className="font-semibold text-lg xl:text-xl text-foreground">{formatSelectedDate(selectedDate)}</h3>
                {!dayData && (
                  <div className="bg-muted/30 rounded-lg p-4 xl:p-6 border border-dashed">
                    <div className="text-muted-foreground space-y-2">
                      <div className="text-xl xl:text-2xl">📝</div>
                      <p className="text-sm font-medium">No projects scheduled</p>
                      <p className="text-xs">This day is free for planning</p>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="text-center text-muted-foreground py-8 xl:py-12">
                <div className="bg-muted/20 rounded-full p-4 xl:p-6 w-fit mx-auto mb-4">
                  <Calendar className="h-6 w-6 xl:h-8 xl:w-8 opacity-50" />
                </div>
                <p className="font-medium">Select a day to view details</p>
                <p className="text-xs mt-1">Click on any calendar date</p>
              </div>
            )}

            {dayData && (
              <div className="space-y-3 xl:space-y-5">
                {dayData.projects.map((projectData) => {
                  const projectColor = projectData.project.color || '#6b7280';
                  const totalTasks = projectData.milestones.reduce((sum, m) => sum + m.tasks.length, 0);
                  const completedTasks = projectData.milestones.reduce(
                    (sum, m) => sum + m.tasks.filter(t => t.derived_status === 'done').length, 
                    0
                  );
                  const projectCompletion = totalTasks > 0 ? (completedTasks / totalTasks) * 100 : 0;

                  return (
                    <Card key={projectData.project.id} className="shadow-lg border-0 bg-gradient-to-br from-card to-card/50 overflow-hidden">
                      <CardHeader className="pb-3 xl:pb-4 bg-gradient-to-r from-muted/20 to-transparent">
                        <div className="flex items-center gap-2 xl:gap-3">
                          <div 
                            className="w-3 h-3 xl:w-4 xl:h-4 rounded-full flex-shrink-0 shadow-lg"
                            style={{ 
                              backgroundColor: projectColor,
                              boxShadow: `0 2px 8px ${projectColor}40`
                            }}
                          />
                          <div className="flex-1 min-w-0">
                            <CardTitle className="text-sm xl:text-base font-semibold truncate">
                              {projectData.project.title}
                            </CardTitle>
                            <div className="flex items-center gap-2 xl:gap-3 mt-1 xl:mt-2">
                              <Progress 
                                value={projectCompletion} 
                                className="h-1.5 xl:h-2 flex-1 bg-muted/30"
                                style={{
                                  '--progress-background': projectColor,
                                } as React.CSSProperties}
                              />
                              <span className="text-xs font-medium text-muted-foreground bg-muted/30 px-2 py-1 rounded-full">
                                {Math.round(projectCompletion)}%
                              </span>
                            </div>
                          </div>
                        </div>
                      </CardHeader>
                      
                      <CardContent className="space-y-3 xl:space-y-5 p-3 xl:p-6">
                        {projectData.milestones.map((milestoneData) => (
                          <div key={milestoneData.milestone.id} className="space-y-2 xl:space-y-3 pb-3 xl:pb-4 border-b border-border/30 last:border-b-0 last:pb-0">
                            <div className="flex items-center gap-2 xl:gap-3">
                              <div 
                                className="w-2.5 h-2.5 xl:w-3 xl:h-3 rounded-full flex-shrink-0 shadow-sm"
                                style={{ 
                                  backgroundColor: darkenHex(projectColor, 0.2),
                                  boxShadow: `0 1px 4px ${darkenHex(projectColor, 0.2)}30`
                                }}
                              />
                              <h4 className="font-medium text-xs xl:text-sm flex-1">{milestoneData.milestone.title}</h4>
                              <Badge 
                                variant="secondary" 
                                className="text-xs font-semibold bg-primary/10 text-primary border-primary/20"
                              >
                                {Math.round(milestoneData.completionPercentage)}%
                              </Badge>
                            </div>

                            {milestoneData.milestone.due_date && (
                              <div className="flex items-center gap-2 text-xs text-muted-foreground ml-4 xl:ml-6 bg-muted/20 rounded-full px-2 xl:px-3 py-1 w-fit">
                                <Clock className="h-3 w-3" />
                                <span>Due: {formatDateFull(milestoneData.milestone.due_date)}</span>
                              </div>
                            )}

                            {milestoneData.tasks.length > 0 && (
                              <div className="ml-4 xl:ml-6 space-y-1.5 xl:space-y-2">
                                {(() => {
                                  const isExpanded = expandedMilestones.has(milestoneData.milestone.id);
                                  const tasksToShow = isExpanded ? milestoneData.tasks : milestoneData.tasks.slice(0, 2);
                                  const remainingTasks = milestoneData.tasks.length - 2;
                                  
                                  return (
                                    <>
                                      {tasksToShow.map((task) => (
                                        <div 
                                          key={task.id} 
                                          className="flex items-center gap-2 xl:gap-3 p-2 xl:p-3 rounded-lg bg-gradient-to-r from-muted/20 to-muted/10 hover:from-muted/30 hover:to-muted/20 transition-all duration-200 group border border-border/30"
                                        >
                                          <div className="flex-shrink-0">
                                            {getStatusIcon(task.derived_status)}
                                          </div>
                                          <div className="flex-1 min-w-0">
                                            <div className="flex items-center gap-1 xl:gap-2 mb-1">
                                              <span className={cn(
                                                "text-xs xl:text-sm font-medium truncate",
                                                task.derived_status === 'done' && "line-through text-muted-foreground"
                                              )}>
                                                {task.title}
                                              </span>
                                              <Badge 
                                                variant={getStatusBadgeVariant(task.derived_status)}
                                                className="text-xs font-semibold hidden xl:inline-flex"
                                              >
                                                {task.derived_status}
                                              </Badge>
                                            </div>
                                            
                                            <div className="flex items-center gap-2 xl:gap-3 text-xs text-muted-foreground">
                                              {task.est_minutes && (
                                                <span className="bg-muted/30 px-1.5 xl:px-2 py-0.5 xl:py-1 rounded-full">Est: {formatTime(task.est_minutes)}</span>
                                              )}
                                              {task.actual_minutes > 0 && (
                                                <span className="bg-muted/30 px-1.5 xl:px-2 py-0.5 xl:py-1 rounded-full">Actual: {formatTime(task.actual_minutes)}</span>
                                              )}
                                            </div>
                                          </div>
                                          
                                          <Button 
                                            variant="ghost" 
                                            size="sm" 
                                            className="opacity-0 group-hover:opacity-100 transition-opacity bg-background/50 hover:bg-background/80 hidden xl:flex"
                                          >
                                            <ExternalLink className="h-3 w-3" />
                                          </Button>
                                        </div>
                                      ))}
                                      
                                      {remainingTasks > 0 && (
                                        <Button
                                          variant="ghost"
                                          size="sm"
                                          onClick={() => toggleMilestoneExpansion(milestoneData.milestone.id)}
                                          className="w-full text-xs text-muted-foreground hover:text-foreground py-1.5 xl:py-2 bg-muted/20 hover:bg-muted/30 rounded-lg border border-dashed hover:border-solid transition-all duration-200 flex items-center justify-center gap-2"
                                        >
                                          {isExpanded ? (
                                            <>
                                              <ChevronUp className="h-3 w-3" />
                                              Show less
                                            </>
                                          ) : (
                                            <>
                                              <ChevronDown className="h-3 w-3" />
                                              +{remainingTasks} more tasks
                                            </>
                                          )}
                                        </Button>
                                      )}
                                    </>
                                  );
                                })()}
                              </div>
                            )}
                          </div>
                        ))}
                        
                        {projectData.milestones.length === 0 && (
                          <div className="text-sm text-muted-foreground text-center py-4 xl:py-6 bg-muted/20 rounded-lg border border-dashed">
                            <div className="space-y-1">
                              <div className="text-lg xl:text-xl">📋</div>
                              <p className="font-medium">No milestones</p>
                              <p className="text-xs">Add some milestones to this project</p>
                            </div>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        </ScrollArea>
      </div>
    </div>
  );
}