import { useState, useMemo } from 'react';
import { Calendar } from '@/components/ui/calendar';
import { DayDetailsSidebar } from './DayDetailsSidebar';
import { useProjectTree, type Project, type Milestone, type ChecklistItem } from '@/hooks/useProjectTree';
import { darkenHex, lightenHex } from '@/lib/colors';
import { getEffectiveDueDate, getEffectiveStartDate, parseFlexibleDate } from '@/lib/dateHierarchy';
import { HoverCard, HoverCardContent, HoverCardTrigger } from '@/components/ui/hover-card';
import { Badge } from '@/components/ui/badge';
import { formatDateFull, formatDateKeyLocal, cn } from '@/lib/utils';

export interface DayData {
  date: Date;
  projects: Array<{
    project: Project;
    milestones: Array<{
      milestone: Milestone;
      tasks: ChecklistItem[];
      completionPercentage: number;
    }>;
  }>;
}

export function ProjectCalendar() {
  const { data: projects, loading } = useProjectTree();
  const [selectedDate, setSelectedDate] = useState<Date | undefined>();

  // Transform project data into calendar-friendly format
  const dayDataMap = useMemo(() => {
    if (!projects) return new Map<string, DayData>();

    const map = new Map<string, DayData>();

    projects.forEach(project => {
      // Get project date range
      const projectStart = project.start_date ? parseFlexibleDate(project.start_date) : null;
      const projectEnd = project.due_date ? parseFlexibleDate(project.due_date) : null;

      project.milestones.forEach(milestone => {
        // Get milestone date range with project fallback
        const milestoneStart = getEffectiveStartDate(null, milestone.start_date, project.start_date);
        const milestoneEnd = getEffectiveDueDate(null, milestone.due_date, project.due_date);

        if (!milestoneStart && !milestoneEnd) return;

        // Calculate milestone completion
        const totalTasks = milestone.checklist.length;
        const completedTasks = milestone.checklist.filter(task => task.derived_status === 'done').length;
        const completionPercentage = totalTasks > 0 ? (completedTasks / totalTasks) * 100 : 0;

        // Generate date range for milestone
        const startDate = milestoneStart ? parseFlexibleDate(milestoneStart) : projectStart;
        const endDate = milestoneEnd ? parseFlexibleDate(milestoneEnd) : projectEnd;

        if (!startDate && !endDate) return;

        const actualStart = new Date(startDate || endDate!);
        const actualEnd = new Date(endDate || startDate!);
        
        // Ensure dates are at local midnight to prevent timezone issues
        actualStart.setHours(0, 0, 0, 0);
        actualEnd.setHours(0, 0, 0, 0);

        // Add each day in the range
        const currentDate = new Date(actualStart);
        while (currentDate <= actualEnd) {
          const dateKey = formatDateKeyLocal(currentDate);
          
          if (!map.has(dateKey)) {
            map.set(dateKey, {
              date: new Date(currentDate),
              projects: []
            });
          }

          const dayData = map.get(dateKey)!;
          let projectData = dayData.projects.find(p => p.project.id === project.id);
          
          if (!projectData) {
            projectData = {
              project,
              milestones: []
            };
            dayData.projects.push(projectData);
          }

          // Add milestone if not already present
          if (!projectData.milestones.find(m => m.milestone.id === milestone.id)) {
            projectData.milestones.push({
              milestone,
              tasks: milestone.checklist,
              completionPercentage
            });
          }

          currentDate.setDate(currentDate.getDate() + 1);
        }
      });
    });

    return map;
  }, [projects]);

  const handleDayClick = (date: Date | undefined) => {
    setSelectedDate(date);
  };

  const selectedDayData = selectedDate ? dayDataMap.get(formatDateKeyLocal(selectedDate)) : null;

  // Calculate stable lane assignments for consistent alignment
  const laneProjectIds = useMemo(() => {
    if (!projects) return [];
    
    // Get all unique projects that appear in the current calendar view
    const projectsInView = new Set<string>();
    dayDataMap.forEach(dayData => {
      dayData.projects.forEach(projectData => {
        projectsInView.add(projectData.project.id);
      });
    });
    
    // Sort projects by their first appearance date and then by title for stability
    const sortedProjects = Array.from(projectsInView)
      .map(projectId => projects.find(p => p.id === projectId)!)
      .filter(Boolean)
      .sort((a, b) => {
        // First sort by earliest start date
        const aStart = a.start_date ? parseFlexibleDate(a.start_date) : new Date(2999, 0, 1);
        const bStart = b.start_date ? parseFlexibleDate(b.start_date) : new Date(2999, 0, 1);
        const dateComparison = aStart.getTime() - bStart.getTime();
        
        // If dates are the same, sort by title for stability
        return dateComparison !== 0 ? dateComparison : a.title.localeCompare(b.title);
      });
    
    // Take the first 3 projects for the main lanes
    return sortedProjects.slice(0, 3).map(p => p.id);
  }, [projects, dayDataMap]);

  // Custom day content renderer
  const renderDayContent = (date: Date) => {
    const dateKey = formatDateKeyLocal(date);
    const dayData = dayDataMap.get(dateKey);

    if (!dayData || dayData.projects.length === 0) {
      return <span className="text-sm">{date.getDate()}</span>;
    }

    return (
      <div className="relative w-full h-full group">
        <span className={cn(
          "text-base font-medium transition-colors",
          selectedDate && formatDateKeyLocal(selectedDate) === dateKey 
            ? "text-primary-foreground" 
            : "text-foreground"
        )}>{date.getDate()}</span>
        
        <div className="absolute inset-x-0 bottom-1 space-y-1">
          {laneProjectIds.map((projectId, laneIndex) => {
            const projectData = dayData.projects.find(p => p.project.id === projectId);
            const isSelected = selectedDate && formatDateKeyLocal(selectedDate) === dateKey;
            
            if (!projectData) {
              // Transparent placeholder to maintain lane alignment
              return (
                <div key={projectId} className="w-full">
                  <div className="h-1.5 w-full opacity-0" />
                </div>
              );
            }
            
            const projectColor = projectData.project.color || '#6b7280';
            
            return (
              <div key={projectData.project.id} className="w-full">
                {/* Project bar */}
                <HoverCard>
                  <HoverCardTrigger asChild>
                    <div
                      className={cn(
                        "h-1.5 w-full rounded-full cursor-pointer transition-all duration-200 shadow-sm",
                        "hover:h-2 hover:shadow-md",
                        isSelected ? "opacity-100 scale-105" : "opacity-75 hover:opacity-100"
                      )}
                      style={{ 
                        backgroundColor: projectColor,
                        boxShadow: `0 2px 8px ${projectColor}20`
                      }}
                    />
                  </HoverCardTrigger>
                  <HoverCardContent className="w-80 p-4" side="top">
                    <div className="space-y-3">
                      <div className="flex items-center gap-3">
                        <div 
                          className="w-3 h-3 rounded-full"
                          style={{ backgroundColor: projectColor }}
                        />
                        <h4 className="font-semibold">{projectData.project.title}</h4>
                      </div>
                      <div className="space-y-2">
                        {projectData.milestones.map(milestoneData => (
                          <div key={milestoneData.milestone.id} className="flex items-center justify-between p-2 rounded-md bg-muted/30">
                            <span className="text-sm font-medium">{milestoneData.milestone.title}</span>
                            <Badge variant="secondary" className="text-xs font-semibold">
                              {Math.round(milestoneData.completionPercentage)}%
                            </Badge>
                          </div>
                        ))}
                      </div>
                    </div>
                  </HoverCardContent>
                </HoverCard>

                {/* Milestone dots */}
                <div className="flex gap-0.5 mt-1 justify-center">
                  {projectData.milestones.slice(0, 6).map((milestoneData, milestoneIndex) => {
                    const milestoneColor = lightenHex(projectColor, 0.2);
                    
                    return (
                      <HoverCard key={milestoneData.milestone.id}>
                        <HoverCardTrigger asChild>
                          <div
                            className={cn(
                              "w-1.5 h-1.5 rounded-full cursor-pointer transition-all duration-200",
                              "hover:w-2 hover:h-2 hover:shadow-sm",
                              isSelected ? "opacity-100" : "opacity-60 hover:opacity-100"
                            )}
                            style={{ 
                              backgroundColor: milestoneColor,
                              boxShadow: `0 1px 3px ${milestoneColor}40`
                            }}
                          />
                        </HoverCardTrigger>
                        <HoverCardContent className="w-72 p-3" side="top">
                          <div className="space-y-2">
                            <div className="flex items-center gap-2">
                              <div 
                                className="w-2 h-2 rounded-full"
                                style={{ backgroundColor: milestoneColor }}
                              />
                              <h5 className="font-medium text-sm">{milestoneData.milestone.title}</h5>
                            </div>
                            <div className="text-xs text-muted-foreground bg-muted/30 rounded p-2">
                              {milestoneData.tasks.length} tasks • {Math.round(milestoneData.completionPercentage)}% complete
                            </div>
                            {milestoneData.milestone.due_date && (
                              <div className="text-xs text-muted-foreground">
                                <strong>Due:</strong> {formatDateFull(milestoneData.milestone.due_date)}
                              </div>
                            )}
                          </div>
                        </HoverCardContent>
                      </HoverCard>
                    );
                  })}
                  {projectData.milestones.length > 6 && (
                    <div className="w-1.5 h-1.5 rounded-full bg-muted-foreground/40 flex items-center justify-center">
                      <span className="text-[6px] text-muted-foreground">+</span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
          {/* Show overflow count for projects not in the main lanes */}
          {dayData.projects.length > laneProjectIds.length && (
            <div className="text-[10px] text-muted-foreground text-center py-0.5 bg-muted/20 rounded-full">
              +{dayData.projects.length - laneProjectIds.length}
            </div>
          )}
        </div>
      </div>
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-muted-foreground">Loading project calendar...</div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-4 gap-6 xl:gap-8 h-full">
      {/* Day Details Card - Shows second on mobile, first on desktop */}
      <div className="xl:col-span-1 order-2 xl:order-1">
        <DayDetailsSidebar
          dayData={selectedDayData}
          selectedDate={selectedDate}
        />
      </div>

      {/* Calendar Card - Shows first on mobile, second on desktop */}
      <div className="xl:col-span-3 order-1 xl:order-2 flex flex-col">
        <div className="bg-gradient-to-br from-card to-card/50 rounded-xl border shadow-lg p-4 md:p-8 flex-1 flex flex-col min-h-[700px]">
          <Calendar
            mode="single"
            selected={selectedDate}
            onSelect={handleDayClick}
            className="w-full h-full flex-1 [&_.rdp-table]:h-full [&_.rdp-tbody]:h-full [&_.rdp-row]:h-full [&_td]:h-20 [&_td]:min-h-[80px]"
            components={{
              DayContent: ({ date }) => renderDayContent(date)
            }}
          />
        </div>
        
        {projects && projects.length === 0 && (
          <div className="mt-6 text-center">
            <div className="bg-muted/30 rounded-lg p-8 border border-dashed">
              <div className="text-muted-foreground space-y-2">
                <div className="text-4xl mb-4">📅</div>
                <p className="text-lg font-medium">No projects to display</p>
                <p className="text-sm">Create some projects to see them on the calendar</p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}