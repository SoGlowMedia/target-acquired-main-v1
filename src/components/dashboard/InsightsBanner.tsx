import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Lightbulb, TrendingUp, X } from 'lucide-react';
import { useState } from 'react';
import { useGuardedQuery } from '@/lib/guardedQuery';
import { supabase } from '@/integrations/supabase/client';

export function InsightsBanner() {
  const [dismissed, setDismissed] = useState(false);
  
  const { data: insight, isLoading } = useGuardedQuery(async () => {
    // Get recent session data to generate insights
    const { data: recentSessions } = await supabase
      .from('focus_sessions')
      .select('duration_minutes, started_at')
      .eq('kind', 'work')
      .not('ended_at', 'is', null)
      .order('started_at', { ascending: false })
      .limit(10);
    
    if (!recentSessions || recentSessions.length < 3) {
      return {
        type: 'welcome',
        message: 'Start tracking your focus sessions to get personalized productivity insights!',
        action: 'Start Focus Session'
      };
    }
    
    // Analyze patterns
    const avgDuration = recentSessions.reduce((sum, s) => sum + (s.duration_minutes || 0), 0) / recentSessions.length;
    const sessionsToday = recentSessions.filter(s => 
      new Date(s.started_at).toDateString() === new Date().toDateString()
    ).length;
    
    if (avgDuration > 45) {
      return {
        type: 'achievement',
        message: `Great job! Your average focus session is ${Math.round(avgDuration)} minutes - that's excellent sustained attention!`,
        action: 'View Analytics'
      };
    }
    
    if (sessionsToday >= 4) {
      return {
        type: 'achievement',
        message: `Productive day! You've completed ${sessionsToday} focus sessions today. Consider taking a longer break.`,
        action: 'View Progress'
      };
    }
    
    return {
      type: 'suggestion',
      message: 'Try the Pomodoro technique: 25-minute focused sessions with 5-minute breaks for optimal productivity.',
      action: 'Start 25min Focus'
    };
  });

  if (dismissed || isLoading || !insight) return null;

  const getBannerStyle = () => {
    switch (insight.type) {
      case 'achievement':
        return 'border-green-200 bg-green-50 dark:border-green-800 dark:bg-green-950';
      case 'suggestion':
        return 'border-blue-200 bg-blue-50 dark:border-blue-800 dark:bg-blue-950';
      default:
        return 'border-primary/20 bg-primary/5';
    }
  };

  const getIconColor = () => {
    switch (insight.type) {
      case 'achievement':
        return 'text-green-600 dark:text-green-400';
      case 'suggestion':
        return 'text-blue-600 dark:text-blue-400';
      default:
        return 'text-primary';
    }
  };

  return (
    <Card className={`${getBannerStyle()} transition-all duration-300`}>
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3 flex-1">
            <div className="mt-0.5">
              {insight.type === 'achievement' ? (
                <TrendingUp className={`h-4 w-4 ${getIconColor()}`} />
              ) : (
                <Lightbulb className={`h-4 w-4 ${getIconColor()}`} />
              )}
            </div>
            
            <div className="space-y-2 flex-1">
              <div className="flex items-center gap-2">
                <Badge variant="secondary" className="text-xs">
                  {insight.type === 'achievement' ? '🎉 Achievement' : '💡 Insight'}
                </Badge>
              </div>
              
              <p className="text-sm text-foreground leading-relaxed">
                {insight.message}
              </p>
              
              <Button size="sm" variant="outline" className="text-xs">
                {insight.action}
              </Button>
            </div>
          </div>
          
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setDismissed(true)}
            className="h-6 w-6 p-0 text-muted-foreground hover:text-foreground"
          >
            <X className="h-3 w-3" />
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}