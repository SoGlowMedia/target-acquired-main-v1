import { useAuth } from '@/contexts/AuthProvider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { WeeklyGoalDialog } from '@/components/WeeklyGoalDialog';
import { Zap, Clock, Sun, Moon, Sunset, Sunrise, Settings } from 'lucide-react';
import { useState } from 'react';
import { useWeeklyProgress } from '@/hooks/useWeeklyProgress';

export function DashboardGreeting() {
  const { user, profile } = useAuth();
  const { progressPercentage, loading: progressLoading } = useWeeklyProgress();
  const [showGoalDialog, setShowGoalDialog] = useState(false);
  const currentHour = new Date().getHours();
  
  const getGreeting = () => {
    if (currentHour < 6) return { text: 'Working late', icon: Moon };
    if (currentHour < 12) return { text: 'Good morning', icon: Sunrise };
    if (currentHour < 17) return { text: 'Good afternoon', icon: Sun };
    if (currentHour < 21) return { text: 'Good evening', icon: Sunset };
    return { text: 'Burning the midnight oil', icon: Moon };
  };

  const getDisplayName = () => {
    // Priority order: profile full_name > profile username > user metadata display_name > email prefix > fallback
    if (profile?.full_name) {
      return profile.full_name;
    }
    if (profile?.username) {
      return profile.username;
    }
    if (user?.user_metadata?.display_name) {
      return user.user_metadata.display_name;
    }
    if (user?.email) {
      return user.email.split('@')[0];
    }
    return 'there';
  };

  const greeting = getGreeting();
  const GreetingIcon = greeting.icon;

  return (
    <div className="space-y-8 relative">
      {/* Decorative background elements */}
      <div className="absolute -top-4 -left-4 w-32 h-32 bg-gradient-primary opacity-5 rounded-full blur-3xl animate-float"></div>
      <div className="absolute -top-8 -right-8 w-24 h-24 bg-gradient-accent opacity-8 rounded-full blur-2xl animate-float" style={{ animationDelay: '1s' }}></div>
      
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 relative z-10">
        <div className="space-y-4">
          <div className="flex items-center gap-4">
            <div className="p-3 rounded-2xl bg-gradient-accent shadow-accent">
              <GreetingIcon className="h-8 w-8 text-white" />
            </div>
            <div>
              <h1 className="text-4xl lg:text-5xl font-bold bg-gradient-brand bg-clip-text text-transparent leading-tight">
                {greeting.text}!
              </h1>
              <h2 className="text-2xl lg:text-3xl font-semibold text-foreground/80 -mt-1">
                {getDisplayName()}
              </h2>
            </div>
          </div>
          <p className="text-muted-foreground text-lg lg:text-xl font-medium max-w-2xl">
            Ready to achieve something amazing today? Your journey to greatness starts now.
          </p>
        </div>
        
        <div className="flex flex-col sm:flex-row gap-4">
          <Badge variant="outline" className="flex items-center gap-3 px-4 py-3 shadow-elegant bg-white/5 backdrop-blur-sm border-white/10">
            <Clock className="h-5 w-5 text-primary" />
            <span className="font-semibold text-base">
              {new Date().toLocaleDateString('en-US', { 
                weekday: 'short', 
                month: 'short', 
                day: 'numeric' 
              })}
            </span>
          </Badge>
          
          <Badge variant="secondary" className="bg-gradient-primary text-white px-4 py-3 micro-interaction border-0">
            <Zap className="h-5 w-5 mr-2" />
            <span className="font-semibold text-base">Focus Mode Ready</span>
          </Badge>
        </div>
      </div>
      
      {/* Progress indicator */}
      <div className="flex items-center gap-4 relative z-10">
        <div className="flex-1 h-3 bg-muted/50 rounded-full overflow-hidden backdrop-blur-sm">
          <div 
            className="h-full bg-gradient-brand rounded-full transition-all duration-2000 ease-out animate-pulse" 
            style={{ width: progressLoading ? '0%' : `${Math.min(progressPercentage, 100)}%` }}
          ></div>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setShowGoalDialog(true)}
          className="flex items-center gap-2 px-3 py-1 h-auto bg-white/5 backdrop-blur-sm border border-white/10 hover:bg-white/10 transition-smooth"
        >
          <Badge variant="outline" className="text-sm font-medium bg-transparent border-0 p-0">
            {progressLoading ? '--' : progressPercentage}% Weekly Goal
          </Badge>
          <Settings className="h-3 w-3 text-muted-foreground" />
        </Button>
      </div>

      <WeeklyGoalDialog open={showGoalDialog} onOpenChange={setShowGoalDialog} />
    </div>
  );
}