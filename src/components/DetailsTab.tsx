import { AnalyticsFilters } from './AnalyticsFilters';
import { ProjectHoursTable } from './ProjectHoursTable';
import { useAnalyticsFilters } from '@/hooks/useAnalyticsFilters';

export function DetailsTab() {
  const { sqlDateRange, filters } = useAnalyticsFilters();
  
  return (
    <div className="space-y-6">
      {/* Details Title */}
      <div className="space-y-1">
        <h2 className="text-2xl font-bold tracking-tight">Project Details</h2>
        <p className="text-muted-foreground">
          In-depth analysis of project hours, milestones, and task performance
        </p>
      </div>
      
      <AnalyticsFilters />
      <ProjectHoursTable 
        dateRange={sqlDateRange}
        projectIds={filters.projectIds}
      />
    </div>
  );
}