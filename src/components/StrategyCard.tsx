import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { AlertTriangle, Target, Calendar, Lightbulb, MoreVertical, Eye, Trash2, Edit, Clock } from 'lucide-react';
import { format } from 'date-fns';
import type { Strategy } from '@/hooks/useStrategies';
import { useStrategies } from '@/hooks/useStrategies';

interface StrategyCardProps {
  strategy: Strategy;
}

export function StrategyCard({ strategy }: StrategyCardProps) {
  const [showDetails, setShowDetails] = useState(false);
  const { deleteStrategy } = useStrategies();

  const handleDelete = () => {
    if (confirm('Are you sure you want to delete this strategy?')) {
      deleteStrategy(strategy.id);
    }
  };

  const getSeverityVariant = (severity: string) => {
    switch (severity) {
      case 'high': return 'destructive';
      case 'medium': return 'outline';
      case 'low': return 'secondary';
      default: return 'secondary';
    }
  };

  const getPriorityVariant = (priority: string) => {
    switch (priority) {
      case 'high': return 'default';
      case 'medium': return 'outline';
      case 'low': return 'secondary';
      default: return 'secondary';
    }
  };

  const getConfidenceVariant = (confidence: string) => {
    switch (confidence) {
      case 'high': return 'default';
      case 'medium': return 'outline';
      case 'low': return 'secondary';
      default: return 'secondary';
    }
  };

  return (
    <>
      <Card className="hover:shadow-md transition-shadow">
        <CardHeader className="pb-3">
          <div className="flex justify-between items-start">
            <div className="flex-1">
              <CardTitle className="text-lg line-clamp-2">{strategy.title}</CardTitle>
              <div className="flex items-center gap-2 mt-2 text-sm text-muted-foreground">
                <Clock className="h-4 w-4" />
                {format(new Date(strategy.created_at), 'MMM d, yyyy')}
              </div>
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm">
                  <MoreVertical className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuItem onClick={() => setShowDetails(true)}>
                  <Eye className="h-4 w-4 mr-2" />
                  View Details
                </DropdownMenuItem>
                <DropdownMenuItem onClick={handleDelete} className="text-destructive">
                  <Trash2 className="h-4 w-4 mr-2" />
                  Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </CardHeader>

        <CardContent>
          {strategy.summary && (
            <p className="text-sm text-muted-foreground mb-3 line-clamp-3">
              {strategy.summary}
            </p>
          )}

          <div className="flex flex-wrap gap-2 mb-3">
            {strategy.tags.map(tag => (
              <Badge key={tag} variant="outline" className="text-xs">
                {tag}
              </Badge>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-4 text-sm">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-destructive" />
              <span>{strategy.insights.risks?.length || 0} Risks</span>
            </div>
            <div className="flex items-center gap-2">
              <Target className="h-4 w-4 text-primary" />
              <span>{strategy.insights.recommendations?.length || 0} Actions</span>
            </div>
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-muted-foreground" />
              <span>{strategy.insights.weeklyFocus?.length || 0} Focus Items</span>
            </div>
            <div className="flex items-center gap-2">
              <Lightbulb className="h-4 w-4 text-muted-foreground" />
              <span>{strategy.insights.scenarios?.length || 0} Scenarios</span>
            </div>
          </div>

          <Button 
            variant="outline" 
            size="sm" 
            onClick={() => setShowDetails(true)}
            className="w-full mt-3"
          >
            View Strategy Details
          </Button>
        </CardContent>
      </Card>

      <Dialog open={showDetails} onOpenChange={setShowDetails}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-xl">{strategy.title}</DialogTitle>
            <DialogDescription>
              Created on {format(new Date(strategy.created_at), 'MMMM d, yyyy')}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-6">
            {strategy.summary && (
              <div>
                <h3 className="font-semibold mb-2">Strategic Summary</h3>
                <p className="text-muted-foreground">{strategy.summary}</p>
              </div>
            )}

            {strategy.insights.risks && strategy.insights.risks.length > 0 && (
              <div>
                <h3 className="font-semibold mb-3 flex items-center gap-2">
                  <AlertTriangle className="h-5 w-5 text-destructive" />
                  Risks & Alerts
                </h3>
                <div className="space-y-3">
                  {strategy.insights.risks.map((risk, index) => (
                    <Card key={index}>
                      <CardContent className="p-4">
                        <div className="flex items-start justify-between mb-2">
                          <h4 className="font-medium">{risk.title}</h4>
                          <Badge variant={getSeverityVariant(risk.severity)}>
                            {risk.severity}
                          </Badge>
                        </div>
                        <p className="text-sm text-muted-foreground">{risk.description}</p>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>
            )}

            {strategy.insights.recommendations && strategy.insights.recommendations.length > 0 && (
              <div>
                <h3 className="font-semibold mb-3 flex items-center gap-2">
                  <Target className="h-5 w-5 text-primary" />
                  Strategic Recommendations
                </h3>
                <div className="space-y-3">
                  {strategy.insights.recommendations.map((rec, index) => (
                    <Card key={index}>
                      <CardContent className="p-4">
                        <div className="flex items-start justify-between mb-2">
                          <h4 className="font-medium">{rec.title}</h4>
                          <Badge variant={getPriorityVariant(rec.priority)}>
                            {rec.priority}
                          </Badge>
                        </div>
                        <p className="text-sm text-muted-foreground">{rec.description}</p>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>
            )}

            {strategy.insights.weeklyFocus && strategy.insights.weeklyFocus.length > 0 && (
              <div>
                <h3 className="font-semibold mb-3 flex items-center gap-2">
                  <Calendar className="h-5 w-5" />
                  Weekly Focus Plan
                </h3>
                <div className="grid gap-3">
                  {strategy.insights.weeklyFocus.map((focus, index) => (
                    <Card key={index}>
                      <CardContent className="p-4">
                        <div className="flex items-center gap-3 mb-2">
                          <Badge variant="outline">{focus.day}</Badge>
                          <h4 className="font-medium">{focus.focus}</h4>
                        </div>
                        <p className="text-sm text-muted-foreground">{focus.tasks}</p>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>
            )}

            {strategy.insights.scenarios && strategy.insights.scenarios.length > 0 && (
              <div>
                <h3 className="font-semibold mb-3 flex items-center gap-2">
                  <Lightbulb className="h-5 w-5" />
                  What-If Scenarios
                </h3>
                <div className="space-y-3">
                  {strategy.insights.scenarios.map((scenario, index) => (
                    <Card key={index}>
                      <CardContent className="p-4">
                        <div className="flex items-start justify-between mb-2">
                          <h4 className="font-medium">{scenario.scenario}</h4>
                          <Badge variant={getConfidenceVariant(scenario.confidence)}>
                            {scenario.confidence} confidence
                          </Badge>
                        </div>
                        <p className="text-sm text-muted-foreground">{scenario.outcome}</p>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}