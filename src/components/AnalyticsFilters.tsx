import { Calendar, Filter, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar as CalendarComponent } from '@/components/ui/calendar';
import { Checkbox } from '@/components/ui/checkbox';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useAnalyticsFilters } from '@/hooks/useAnalyticsFilters';
import { useGuardedQuery } from '@/lib/guardedQuery';
import { supabase } from '@/integrations/supabase/client';
import { format } from 'date-fns';
import { useState } from 'react';

interface Project {
  id: string;
  title: string;
  color: string;
}

export function AnalyticsFilters() {
  const { filters, updateFilters, updateTimeRange, resetFilters } = useAnalyticsFilters();
  const [projectSearch, setProjectSearch] = useState('');
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [projectsOpen, setProjectsOpen] = useState(false);

  // Fetch available projects
  const { data: projects = [] } = useGuardedQuery(async () => {
    const { data, error } = await supabase
      .from('projects')
      .select('id, title, color')
      .order('title');
    
    if (error) throw error;
    return data as Project[];
  }, ['analytics-projects']);

  const selectedProjects = projects.filter(p => filters.projectIds.includes(p.id));
  const hasActiveFilters = filters.timeRange !== 'month' || filters.projectIds.length > 0;

  return (
    <Card className="sticky top-16 z-30 bg-background/95 backdrop-blur-sm border-border/50">
      <CardContent className="p-4 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-muted-foreground" />
            <span className="font-medium text-sm">Filters</span>
            {hasActiveFilters && (
              <Badge variant="secondary" className="text-xs">
                {filters.projectIds.length + (filters.timeRange !== 'month' ? 1 : 0)} active
              </Badge>
            )}
          </div>
          {hasActiveFilters && (
            <Button
              variant="ghost"
              size="sm"
              onClick={resetFilters}
              className="h-8 px-2 text-xs"
            >
              <X className="h-3 w-3 mr-1" />
              Clear
            </Button>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {/* Time Range Filter */}
          <Select value={filters.timeRange} onValueChange={updateTimeRange}>
            <SelectTrigger className="w-auto min-w-[120px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="week">Last 7 days</SelectItem>
              <SelectItem value="month">Last 30 days</SelectItem>
              <SelectItem value="quarter">Last 3 months</SelectItem>
              <SelectItem value="year">Last year</SelectItem>
              <SelectItem value="custom">Custom range</SelectItem>
            </SelectContent>
          </Select>

          {/* Custom Date Range */}
          {filters.timeRange === 'custom' && (
            <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
              <PopoverTrigger asChild>
                <Button variant="outline" size="sm" className="gap-2">
                  <Calendar className="h-4 w-4" />
                  {format(filters.dateRange.from, 'MMM dd')} - {format(filters.dateRange.to, 'MMM dd')}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <CalendarComponent
                  mode="range"
                  selected={{
                    from: filters.dateRange.from,
                    to: filters.dateRange.to
                  }}
                  onSelect={(range) => {
                    if (range?.from && range?.to) {
                      updateFilters({
                        dateRange: { from: range.from, to: range.to }
                      });
                      setCalendarOpen(false);
                    }
                  }}
                  numberOfMonths={2}
                />
              </PopoverContent>
            </Popover>
          )}

          {/* Project Filter */}
          <Popover open={projectsOpen} onOpenChange={setProjectsOpen}>
            <PopoverTrigger asChild>
              <Button variant="outline" size="sm" className="gap-2">
                Projects
                {filters.projectIds.length > 0 && (
                  <Badge variant="secondary" className="text-xs ml-1">
                    {filters.projectIds.length}
                  </Badge>
                )}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-80 p-0" align="start">
              <div className="p-3 border-b">
                <h4 className="font-medium">Select Projects</h4>
                <p className="text-sm text-muted-foreground">
                  Filter analytics by specific projects
                </p>
              </div>
              <ScrollArea className="h-64">
                <div className="p-3 space-y-3">
                  {projects.map((project) => (
                    <div key={project.id} className="flex items-center space-x-2">
                      <Checkbox
                        id={project.id}
                        checked={filters.projectIds.includes(project.id)}
                        onCheckedChange={(checked) => {
                          if (checked) {
                            updateFilters({
                              projectIds: [...filters.projectIds, project.id]
                            });
                          } else {
                            updateFilters({
                              projectIds: filters.projectIds.filter(id => id !== project.id)
                            });
                          }
                        }}
                      />
                      <div className="flex items-center gap-2 flex-1">
                        <div
                          className="w-3 h-3 rounded-full"
                          style={{ backgroundColor: project.color }}
                        />
                        <label
                          htmlFor={project.id}
                          className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer flex-1"
                        >
                          {project.title}
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
              </ScrollArea>
            </PopoverContent>
          </Popover>
        </div>

        {/* Active Filters Display */}
        {selectedProjects.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {selectedProjects.map((project) => (
              <Badge key={project.id} variant="secondary" className="text-xs gap-1">
                <div
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: project.color }}
                />
                {project.title}
                <button
                  onClick={() => updateFilters({
                    projectIds: filters.projectIds.filter(id => id !== project.id)
                  })}
                  className="ml-1 hover:bg-muted-foreground/20 rounded-full p-0.5"
                >
                  <X className="h-2 w-2" />
                </button>
              </Badge>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}