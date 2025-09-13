import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { subDays, format, startOfDay, endOfDay } from 'date-fns';

export interface AnalyticsFilters {
  dateRange: {
    from: Date;
    to: Date;
  };
  projectIds: string[];
  timeRange: 'week' | 'month' | 'quarter' | 'year' | 'custom';
}

export function useAnalyticsFilters() {
  const [searchParams, setSearchParams] = useSearchParams();
  
  // Derive filters directly from URL params (URL as single source of truth)
  const filters = useMemo((): AnalyticsFilters => {
    const timeRange = (searchParams.get('timeRange') as AnalyticsFilters['timeRange']) || 'month';
    const projectIds = searchParams.get('projects')?.split(',').filter(Boolean) || [];
    
    let from: Date, to: Date;
    const now = new Date();
    
    switch (timeRange) {
      case 'week':
        from = subDays(now, 7);
        to = now;
        break;
      case 'quarter':
        from = subDays(now, 90);
        to = now;
        break;
      case 'year':
        from = subDays(now, 365);
        to = now;
        break;
      case 'custom':
        from = searchParams.get('from') ? new Date(searchParams.get('from')!) : subDays(now, 30);
        to = searchParams.get('to') ? new Date(searchParams.get('to')!) : now;
        break;
      default: // month
        from = subDays(now, 30);
        to = now;
    }
    
    return {
      dateRange: { from: startOfDay(from), to: endOfDay(to) },
      projectIds,
      timeRange,
    };
  }, [searchParams]);

  const updateFilters = useCallback((newFilters: Partial<AnalyticsFilters>) => {
    const updated = { ...filters, ...newFilters };
    
    // Update URL params only
    const params = new URLSearchParams();
    params.set('timeRange', updated.timeRange);
    if (updated.projectIds.length > 0) {
      params.set('projects', updated.projectIds.join(','));
    }
    if (updated.timeRange === 'custom') {
      params.set('from', format(updated.dateRange.from, 'yyyy-MM-dd'));
      params.set('to', format(updated.dateRange.to, 'yyyy-MM-dd'));
    }
    
    setSearchParams(params);
  }, [filters, setSearchParams]);

  const updateTimeRange = useCallback((timeRange: AnalyticsFilters['timeRange']) => {
    const now = new Date();
    let from: Date, to: Date;
    
    switch (timeRange) {
      case 'week':
        from = subDays(now, 7);
        to = now;
        break;
      case 'quarter':
        from = subDays(now, 90);
        to = now;
        break;
      case 'year':
        from = subDays(now, 365);
        to = now;
        break;
      default: // month
        from = subDays(now, 30);
        to = now;
    }
    
    if (timeRange !== 'custom') {
      updateFilters({
        timeRange,
        dateRange: { from: startOfDay(from), to: endOfDay(to) }
      });
    } else {
      updateFilters({ timeRange });
    }
  }, [updateFilters]);

  const sqlDateRange = useMemo(() => ({
    from: format(filters.dateRange.from, 'yyyy-MM-dd HH:mm:ss'),
    to: format(filters.dateRange.to, 'yyyy-MM-dd HH:mm:ss'),
  }), [filters.dateRange]);

  const resetFilters = useCallback(() => {
    const now = new Date();
    updateFilters({
      timeRange: 'month',
      dateRange: { from: startOfDay(subDays(now, 30)), to: endOfDay(now) },
      projectIds: [],
    });
  }, [updateFilters]);

  return {
    filters,
    updateFilters,
    updateTimeRange,
    sqlDateRange,
    resetFilters,
  };
}