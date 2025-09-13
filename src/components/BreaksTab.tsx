import { AnalyticsFilters } from './AnalyticsFilters';
import { BreakTimeAnalytics } from './BreakTimeAnalytics';
import { useAnalyticsFilters } from '@/hooks/useAnalyticsFilters';

export function BreaksTab() {
  const { sqlDateRange, filters } = useAnalyticsFilters();
  
  return (
    <div className="space-y-6">
      {/* Breaks Title */}
      <div className="space-y-1">
        <h2 className="text-2xl font-bold tracking-tight">Break Analysis</h2>
        <p className="text-muted-foreground">
          Track break patterns and maintain healthy work-rest balance
        </p>
      </div>
      
      <AnalyticsFilters />
      <BreakTimeAnalytics 
        dateRange={sqlDateRange}
        projectIds={filters.projectIds}
      />
    </div>
  );
}