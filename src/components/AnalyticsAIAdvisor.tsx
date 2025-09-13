import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { AnalyticsFilters } from './AnalyticsFilters';
import { useAIInsights, type AIInsights } from '@/hooks/useAIInsights';
import { useTasksWithPerformance } from '@/hooks/useTasksWithPerformance';
import { useAnalyticsFilters } from '@/hooks/useAnalyticsFilters';
import { SaveStrategyDialog } from '@/components/SaveStrategyDialog';
import { Brain, AlertTriangle, Lightbulb, Calendar, Target, Sparkles, MessageSquare, BookmarkPlus } from 'lucide-react';
import { useMemo } from 'react';

export function AnalyticsAIAdvisor() {
  const { data: allTasks, loading: tasksLoading } = useTasksWithPerformance();
  const { filters } = useAnalyticsFilters();
  const { generateInsights, loading, error } = useAIInsights();
  
  const [insights, setInsights] = useState<AIInsights | null>(null);
  const [showSaveDialog, setShowSaveDialog] = useState(false);
  const [userInput, setUserInput] = useState({
    successes: '',
    challenges: '',
    goalFocus: '',
    timeHorizon: 'week'
  });

  // Filter tasks based on current analytics filters
  const filteredTasks = useMemo(() => {
    if (!allTasks) return [];
    
    let filtered = allTasks;
    
    // Apply project filter if active
    if (filters.projectIds.length > 0) {
      filtered = filtered.filter(task => 
        task.project_id && filters.projectIds.includes(task.project_id)
      );
    }
    
    return filtered;
  }, [allTasks, filters.projectIds]);

  const handleGenerateInsights = async () => {
    if (filteredTasks.length === 0) return;
    
    const result = await generateInsights(userInput, filteredTasks);
    if (result) {
      setInsights(result);
    }
  };

  const getSeverityVariant = (severity: 'high' | 'medium' | 'low') => {
    switch (severity) {
      case 'high': return 'destructive';
      case 'medium': return 'secondary';
      case 'low': return 'outline';
      default: return 'outline';
    }
  };

  const getPriorityVariant = (priority: 'high' | 'medium' | 'low') => {
    switch (priority) {
      case 'high': return 'default';
      case 'medium': return 'secondary';
      case 'low': return 'outline';
      default: return 'outline';
    }
  };

  const getConfidenceVariant = (confidence: 'high' | 'medium' | 'low') => {
    switch (confidence) {
      case 'high': return 'default';
      case 'medium': return 'secondary';
      case 'low': return 'outline';
      default: return 'outline';
    }
  };

  if (tasksLoading) {
    return (
      <div className="space-y-6">
        <div className="space-y-1">
          <h2 className="text-2xl font-bold tracking-tight">AI Strategy Advisor</h2>
          <p className="text-muted-foreground">Loading project data...</p>
        </div>
        <AnalyticsFilters />
        <div className="grid gap-4">
          <Skeleton className="h-32" />
          <Skeleton className="h-24" />
        </div>
      </div>
    );
  }

  if (filteredTasks.length === 0) {
    return (
      <div className="space-y-6">
        <div className="space-y-1">
          <h2 className="text-2xl font-bold tracking-tight">AI Strategy Advisor</h2>
          <p className="text-muted-foreground">AI-powered insights and strategic recommendations for your projects</p>
        </div>
        <AnalyticsFilters />
        <Card>
          <CardContent className="p-6 text-center">
            <Brain className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
            <h3 className="text-lg font-semibold mb-2">No Project Data Available</h3>
            <p className="text-muted-foreground">
              Please select projects in the filters above or create some projects with focus sessions to get AI insights.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="space-y-1">
        <h2 className="text-2xl font-bold tracking-tight">AI Strategy Advisor</h2>
        <p className="text-muted-foreground">
          AI-powered insights and strategic recommendations based on your project data
        </p>
      </div>

      {/* Analytics Filters */}
      <AnalyticsFilters />

      {/* Input Form */}
      <Card className="shadow-elegant">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <MessageSquare className="h-5 w-5" />
            Share Your Context
          </CardTitle>
          <CardDescription>
            Help the AI understand your current situation to provide better strategic advice.
            The AI analyzes variance trends (estimated vs. actual time) to identify bottlenecks and suggest improvements.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="successes">Recent Successes</Label>
              <Textarea
                id="successes"
                placeholder="What's been going well in your projects lately?"
                value={userInput.successes}
                onChange={(e) => setUserInput(prev => ({ ...prev, successes: e.target.value }))}
                className="min-h-[80px]"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="challenges">Current Challenges</Label>
              <Textarea
                id="challenges"
                placeholder="What obstacles or difficulties are you facing?"
                value={userInput.challenges}
                onChange={(e) => setUserInput(prev => ({ ...prev, challenges: e.target.value }))}
                className="min-h-[80px]"
              />
            </div>
          </div>
          
          <div className="grid md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="goalFocus">Primary Goal Focus</Label>
              <Input
                id="goalFocus"
                placeholder="e.g., Meeting deadlines, improving efficiency..."
                value={userInput.goalFocus}
                onChange={(e) => setUserInput(prev => ({ ...prev, goalFocus: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="timeHorizon">Time Horizon</Label>
              <Select value={userInput.timeHorizon} onValueChange={(value) => setUserInput(prev => ({ ...prev, timeHorizon: value }))}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="week">This Week</SelectItem>
                  <SelectItem value="month">This Month</SelectItem>
                  <SelectItem value="quarter">This Quarter</SelectItem>
                  <SelectItem value="year">This Year</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex justify-between items-center pt-2">
            <p className="text-sm text-muted-foreground">
              Analyzing {filteredTasks.length} task{filteredTasks.length !== 1 ? 's' : ''} from {new Set(filteredTasks.map(t => t.project_id)).size} project{new Set(filteredTasks.map(t => t.project_id)).size !== 1 ? 's' : ''}
            </p>
            <Button 
              onClick={handleGenerateInsights} 
              disabled={loading}
              className="shadow-primary"
            >
              {loading ? (
                <>
                  <Sparkles className="h-4 w-4 mr-2 animate-spin" />
                  Analyzing...
                </>
              ) : (
                <>
                  <Brain className="h-4 w-4 mr-2" />
                  Get AI Insights
                </>
              )}
            </Button>
          </div>

          {error && (
            <div className="p-3 bg-destructive/10 border border-destructive/20 rounded-md">
              <p className="text-sm text-destructive">{error}</p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* AI Insights Results */}
      {insights && (
        <div className="space-y-6">
          {/* Summary */}
          <Card className="shadow-elegant">
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2">
                  <Target className="h-5 w-5" />
                  Strategic Summary
                </CardTitle>
                <Button 
                  variant="outline"
                  onClick={() => insights && setShowSaveDialog(true)}
                  className="flex items-center gap-2"
                >
                  <BookmarkPlus className="h-4 w-4" />
                  Save Strategy
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <p className="text-foreground leading-relaxed">{insights.summary}</p>
            </CardContent>
          </Card>

          {/* Risks & Alerts */}
          {insights.risks.length > 0 && (
            <Card className="shadow-elegant">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <AlertTriangle className="h-5 w-5" />
                  Risks & Alerts
                </CardTitle>
                <CardDescription>
                  Potential issues that need attention
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {insights.risks.map((risk, index) => (
                    <div key={index} className="border rounded-lg p-4">
                      <div className="flex items-start justify-between mb-2">
                        <h4 className="font-semibold">{risk.title}</h4>
                        <Badge variant={getSeverityVariant(risk.severity)}>
                          {risk.severity}
                        </Badge>
                      </div>
                      <p className="text-muted-foreground text-sm">{risk.description}</p>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Strategic Recommendations */}
          {insights.recommendations.length > 0 && (
            <Card className="shadow-elegant">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Lightbulb className="h-5 w-5" />
                  Strategic Recommendations
                </CardTitle>
                <CardDescription>
                  Actionable advice to improve your productivity
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {insights.recommendations.map((rec, index) => (
                    <div key={index} className="border rounded-lg p-4">
                      <div className="flex items-start justify-between mb-2">
                        <h4 className="font-semibold">{rec.title}</h4>
                        <Badge variant={getPriorityVariant(rec.priority)}>
                          {rec.priority}
                        </Badge>
                      </div>
                      <p className="text-muted-foreground text-sm">{rec.description}</p>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Weekly Focus Plan */}
          {insights.weeklyFocus.length > 0 && (
            <Card className="shadow-elegant">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Calendar className="h-5 w-5" />
                  Weekly Focus Plan
                </CardTitle>
                <CardDescription>
                  Suggested focus areas for the upcoming week
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {insights.weeklyFocus.map((focus, index) => (
                    <div key={index}>
                      <div className="flex items-center gap-3 mb-2">
                        <Badge variant="outline">{focus.day}</Badge>
                        <h4 className="font-semibold">{focus.focus}</h4>
                      </div>
                      <p className="text-muted-foreground text-sm ml-16">{focus.tasks}</p>
                      {index < insights.weeklyFocus.length - 1 && <Separator className="mt-3" />}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {/* What-If Scenarios */}
          {insights.scenarios.length > 0 && (
            <Card className="shadow-elegant">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Sparkles className="h-5 w-5" />
                  What-If Scenarios
                </CardTitle>
                <CardDescription>
                  Potential outcomes based on different strategic choices
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {insights.scenarios.map((scenario, index) => (
                    <div key={index} className="border rounded-lg p-4">
                      <div className="flex items-start justify-between mb-2">
                        <h4 className="font-semibold">{scenario.scenario}</h4>
                        <Badge variant={getConfidenceVariant(scenario.confidence)}>
                          {scenario.confidence} confidence
                        </Badge>
                      </div>
                      <p className="text-muted-foreground text-sm">{scenario.outcome}</p>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* Save Strategy Dialog */}
      {insights && (
        <SaveStrategyDialog
          open={showSaveDialog}
          onOpenChange={setShowSaveDialog}
          insights={insights}
          projectFilters={filters.projectIds.length > 0 ? { projectIds: filters.projectIds } : undefined}
        />
      )}
    </div>
  );
}