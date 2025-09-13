import React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Clock, BookOpen, Target, TrendingUp } from 'lucide-react';
import { useStudyTimeRollups } from '@/hooks/useStudyTime';
import { useAnalyticsFilters } from '@/hooks/useAnalyticsFilters';

export const StudyTimeTab: React.FC = () => {
  const { filters } = useAnalyticsFilters();
  const { studyTimeData, isLoading, totalStudyMinutes, totalSessions } = useStudyTimeRollups(filters.dateRange);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <Card key={i}>
              <CardHeader className="pb-3">
                <Skeleton className="h-4 w-16" />
                <Skeleton className="h-8 w-24" />
              </CardHeader>
            </Card>
          ))}
        </div>
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <Card key={i}>
              <CardHeader>
                <Skeleton className="h-6 w-48" />
                <Skeleton className="h-4 w-32" />
              </CardHeader>
              <CardContent>
                <Skeleton className="h-4 w-full mb-2" />
                <Skeleton className="h-4 w-3/4" />
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  const formatTime = (minutes: number) => {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    if (hours > 0) {
      return `${hours}h ${mins}m`;
    }
    return `${mins}m`;
  };

  return (
    <div className="space-y-6">
      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Study Time</CardTitle>
            <Clock className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatTime(totalStudyMinutes)}</div>
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Study Sessions</CardTitle>
            <Target className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalSessions}</div>
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Avg Session</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {totalSessions > 0 ? formatTime(Math.round(totalStudyMinutes / totalSessions)) : '0m'}
            </div>
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Active Study Sets</CardTitle>
            <BookOpen className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{studyTimeData.length}</div>
          </CardContent>
        </Card>
      </div>

      {/* Study Time Breakdown */}
      <div className="space-y-4">
        <div>
          <h3 className="text-lg font-semibold mb-4">Study Time by Set & Project</h3>
          {studyTimeData.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-12">
                <BookOpen className="w-12 h-12 text-muted-foreground mb-4" />
                <h4 className="text-lg font-semibold mb-2">No Study Time Yet</h4>
                <p className="text-muted-foreground text-center max-w-md">
                  Start studying with your study sets to see detailed time analytics here.
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {studyTimeData.map((item, index) => (
                <Card key={index} className="hover:shadow-md transition-shadow">
                  <CardHeader className="pb-3">
                    <div className="flex justify-between items-start">
                      <div className="flex-1">
                        <CardTitle className="text-base">
                          {item.study_set_title || 'Untitled Study Set'}
                        </CardTitle>
                        <CardDescription className="flex items-center gap-2 mt-1">
                          {item.project_title && (
                            <Badge variant="outline" className="text-xs">
                              {item.project_title}
                            </Badge>
                          )}
                          {item.milestone_title && (
                            <Badge variant="secondary" className="text-xs">
                              {item.milestone_title}
                            </Badge>
                          )}
                        </CardDescription>
                      </div>
                      <div className="text-right">
                        <div className="text-xl font-bold text-primary">
                          {formatTime(item.total_minutes)}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {item.session_count} session{item.session_count !== 1 ? 's' : ''}
                        </div>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="pt-0">
                    <div className="grid grid-cols-3 gap-4 text-sm">
                      <div>
                        <div className="text-muted-foreground">Avg Session</div>
                        <div className="font-medium">
                          {formatTime(Math.round(Number(item.avg_session_minutes)))}
                        </div>
                      </div>
                      <div>
                        <div className="text-muted-foreground">Sessions</div>
                        <div className="font-medium">{item.session_count}</div>
                      </div>
                      <div>
                        <div className="text-muted-foreground">Last Studied</div>
                        <div className="font-medium">
                          {item.last_studied_at ? 
                            new Date(item.last_studied_at).toLocaleDateString() : 
                            'Never'
                          }
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};