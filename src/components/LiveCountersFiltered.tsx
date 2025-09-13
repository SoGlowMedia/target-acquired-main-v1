import { Target, PlayCircle } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useGuardedQuery } from '@/lib/guardedQuery';
import { supabase } from '@/integrations/supabase/client';
import { minutesToHours } from '@/lib/utils';

interface LiveCountersFilteredProps {
  projectIds: string[];
  sqlDateRange: { from: string; to: string };
}

export function LiveCountersFiltered({ projectIds, sqlDateRange }: LiveCountersFilteredProps) {
  const { data: filteredMetrics, isLoading } = useGuardedQuery(async () => {
    // Build focus sessions query with consistent filtering
    let sessionsQuery = supabase
      .from('focus_sessions')
      .select('duration_minutes, started_at, checklist_item_id, project_id')
      .eq('kind', 'work')
      .not('ended_at', 'is', null)
      .gte('started_at', sqlDateRange.from)
      .lte('started_at', sqlDateRange.to);

    if (projectIds.length > 0) {
      sessionsQuery = sessionsQuery.in('project_id', projectIds);
    }

    const { data: sessions, error } = await sessionsQuery;
    if (error) throw error;

    const totalMinutes = sessions?.reduce((sum, session) => sum + (session.duration_minutes || 0), 0) || 0;
    const sessionCount = sessions?.length || 0;

    return { totalMinutes, sessionCount };
  }, ['filtered-live-counters', sqlDateRange.from, sqlDateRange.to, projectIds.slice().sort().join(',')]);

  const isFiltered = projectIds.length > 0;

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            Focus Time
            {isFiltered && <Badge variant="outline" className="text-xs">Filtered</Badge>}
          </CardTitle>
          <Target className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">
            {isLoading ? (
              <div className="animate-pulse bg-muted rounded h-8 w-16" />
            ) : (
              `${minutesToHours(filteredMetrics?.totalMinutes || 0)}h`
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            {isFiltered ? 'In selected range' : 'Total in range'}
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            Sessions
            {isFiltered && <Badge variant="outline" className="text-xs">Filtered</Badge>}
          </CardTitle>
          <PlayCircle className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">
            {isLoading ? (
              <div className="animate-pulse bg-muted rounded h-8 w-12" />
            ) : (
              filteredMetrics?.sessionCount || 0
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            {isFiltered ? 'In selected range' : 'Completed in range'}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}