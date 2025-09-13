
import { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthProvider';
import { TrialBanner } from '@/components/TrialBanner';
import { AITourModal } from '@/components/onboarding/AITourModal';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Sparkles } from 'lucide-react';
import {
  DashboardGreeting,
  QuickActions,
  ContinueWorkSection,
  CompactTimer,
  EnhancedKPIs,
  InsightsBanner,
  UpcomingTasks,
  RecentActivity
} from '@/components/dashboard';
import { DashboardRefreshButton } from '@/components/dashboard/DashboardRefreshButton';
import Landing from './Landing';

const Index = () => {
  const { user } = useAuth();
  const [showAITour, setShowAITour] = useState(false);

  // Check if user should see the AI tour (only once automatically)
  useEffect(() => {
    if (user) {
      const hasSeenTour = localStorage.getItem('aiTourSeen_v1') === 'true';
      const hasSeenAutoTour = localStorage.getItem('aiTourAutoShown_v1') === 'true';
      
      // Show automatically only if never seen and never auto-shown before
      if (!hasSeenTour && !hasSeenAutoTour) {
        setShowAITour(true);
        localStorage.setItem('aiTourAutoShown_v1', 'true');
      }
    }
  }, [user]);

  // Show landing page for non-authenticated users
  if (!user) {
    return <Landing />;
  }

  // Show dashboard for authenticated users
  return (
    <div className="min-h-screen bg-gradient-subtle overflow-hidden">
      {/* Enhanced background with animated elements */}
      <div className="fixed inset-0 -z-10">
        <div className="absolute top-20 right-20 w-96 h-96 bg-gradient-primary opacity-5 rounded-full blur-3xl animate-float"></div>
        <div className="absolute bottom-20 left-20 w-64 h-64 bg-gradient-accent opacity-5 rounded-full blur-3xl animate-float" style={{ animationDelay: '2s' }}></div>
      </div>
      
      <div className="container mx-auto px-4 py-8 space-y-10 relative z-10">
        <TrialBanner />
        
        {/* Above the fold - Enhanced spacing and animations */}
        <div className="space-y-8">
          <div className="animate-slide-up">
            <DashboardGreeting />
          </div>
          
          {/* AI Features CTA and Refresh - Enhanced design */}
          <div className="flex justify-center items-center gap-6 animate-fade-in" style={{ animationDelay: '0.2s' }}>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowAITour(true)}
              className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-smooth hover:shadow-elegant backdrop-blur-sm bg-white/5 border border-white/10"
            >
              <Sparkles className="h-4 w-4" />
              What's new: AI features
              <Badge variant="outline" className="text-xs bg-gradient-accent text-accent-foreground border-accent/30">Tour</Badge>
            </Button>
            
            <DashboardRefreshButton />
          </div>
          
          <div className="animate-fade-in" style={{ animationDelay: '0.3s' }}>
            <QuickActions />
          </div>
        </div>

        {/* Insights Banner - Enhanced spacing */}
        <div className="animate-fade-in" style={{ animationDelay: '0.4s' }}>
          <InsightsBanner />
        </div>

        {/* KPIs Section - Enhanced spacing */}
        <div className="animate-fade-in" style={{ animationDelay: '0.5s' }}>
          <EnhancedKPIs />
        </div>

        {/* Main Dashboard Grid - Enhanced layout with better spacing */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-10 animate-fade-in" style={{ animationDelay: '0.6s' }}>
          {/* Left Column - Continue Work & Timer */}
          <div className="space-y-8">
            <ContinueWorkSection />
            <CompactTimer />
          </div>

          {/* Middle Column - Upcoming Tasks */}
          <div>
            <UpcomingTasks />
          </div>

          {/* Right Column - Recent Activity */}
          <div>
            <RecentActivity />
          </div>
        </div>
        
        {/* Bottom spacing for mobile scroll */}
        <div className="h-20"></div>
      </div>
      
      <AITourModal
        open={showAITour}
        onOpenChange={setShowAITour}
      />
    </div>
  );
};

export default Index;
