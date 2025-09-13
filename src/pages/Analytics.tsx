import { OverviewTab } from '@/components/OverviewTab';
import { ChartsTab } from '@/components/ChartsTab';
import { DetailsTab } from '@/components/DetailsTab';
import { BreaksTab } from '@/components/BreaksTab';
import { AnalyticsAIAdvisor } from '@/components/AnalyticsAIAdvisor';
import { StudyTimeTab } from '@/components/StudyTimeTab';
import { useAuth } from '@/contexts/AuthProvider';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Link } from 'react-router-dom';
import { BarChart3, Clock, Table, TrendingUp, Brain, BookOpen } from 'lucide-react';

export default function Analytics() {
  const { user } = useAuth();

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Card>
          <CardContent className="p-6 text-center">
            <h1 className="text-2xl font-bold mb-4">Please sign in</h1>
            <p className="text-muted-foreground mb-6">You need to be authenticated to view analytics.</p>
            <Link to="/auth">
              <Button>Go to Sign In</Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-6 space-y-6">
      <PageHeader 
        icon={BarChart3}
        title="Analytics Dashboard"
        description="Track your productivity and project progress over time"
      />

      {/* Tabbed Content */}
      <Tabs defaultValue="overview" className="space-y-6">
        <div className="sticky top-4 z-10 bg-background/80 backdrop-blur-sm pb-4 border-b">
          <TabsList className="grid w-full grid-cols-6 shadow-elegant">
            <TabsTrigger value="overview" className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4" />
              <span className="hidden sm:inline">Overview</span>
            </TabsTrigger>
            <TabsTrigger value="charts" className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4" />
              <span className="hidden sm:inline">Charts</span>
            </TabsTrigger>
            <TabsTrigger value="details" className="flex items-center gap-2">
              <Table className="h-4 w-4" />
              <span className="hidden sm:inline">Details</span>
            </TabsTrigger>
            <TabsTrigger value="breaks" className="flex items-center gap-2">
              <Clock className="h-4 w-4" />
              <span className="hidden sm:inline">Breaks</span>
            </TabsTrigger>
            <TabsTrigger value="study" className="flex items-center gap-2">
              <BookOpen className="h-4 w-4" />
              <span className="hidden sm:inline">Study Time</span>
            </TabsTrigger>
            <TabsTrigger value="ai" className="flex items-center gap-2">
              <Brain className="h-4 w-4" />
              <span className="hidden sm:inline">AI Strategy</span>
            </TabsTrigger>
          </TabsList>
        </div>
        <TabsContent value="overview" className="space-y-6 mt-6">
          <OverviewTab />
        </TabsContent>

        <TabsContent value="charts" className="space-y-6 mt-6">
          <ChartsTab />
        </TabsContent>

        <TabsContent value="details" className="space-y-6 mt-6">
          <DetailsTab />
        </TabsContent>

        <TabsContent value="breaks" className="space-y-6 mt-6">
          <BreaksTab />
        </TabsContent>

        <TabsContent value="study" className="space-y-6 mt-6">
          <StudyTimeTab />
        </TabsContent>

        <TabsContent value="ai" className="space-y-6 mt-6">
          <AnalyticsAIAdvisor />
        </TabsContent>
      </Tabs>
    </div>
  );
}