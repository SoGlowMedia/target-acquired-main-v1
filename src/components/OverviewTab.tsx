import { AnalyticsFilters } from './AnalyticsFilters';
import { AnalyticsKPIs } from './AnalyticsKPIs';
import { LiveCountersFiltered } from './LiveCountersFiltered';
import { useAnalyticsFilters } from '@/hooks/useAnalyticsFilters';

export function OverviewTab() {
  const { filters, sqlDateRange } = useAnalyticsFilters();
  
  return (
    <div className="space-y-6">
      {/* Overview Title */}
      <div className="space-y-1">
        <h2 className="text-2xl font-bold tracking-tight">Dashboard Overview</h2>
        <p className="text-muted-foreground">
          Key metrics and real-time insights into your productivity patterns
        </p>
      </div>
      
      <AnalyticsFilters />
      <AnalyticsKPIs 
        projectIds={filters.projectIds}
        sqlDateRange={sqlDateRange}
      />
      <LiveCountersFiltered 
        projectIds={filters.projectIds}
        sqlDateRange={sqlDateRange}
      />
    </div>
  );
}