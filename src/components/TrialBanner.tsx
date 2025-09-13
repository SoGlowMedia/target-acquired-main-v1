import React from 'react';
import { useSubscription } from '@/contexts/SubscriptionProvider';
import { useUserRole } from '@/hooks/useUserRole';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Clock, Crown, Zap } from 'lucide-react';
import { cn } from '@/lib/utils';

export const TrialBanner: React.FC = () => {
  const { 
    is_trial, 
    trial_end_date, 
    trial_expired, 
    subscription_tier, 
    access_type,
    createCheckout,
    loading 
  } = useSubscription();

  const { isPrivileged } = useUserRole();

  // Don't show banner if loading or user has paid subscription, admin grant, privileged access, or is privileged user
  if (loading || access_type === 'subscription' || access_type === 'admin_grant' || access_type === 'privileged' || isPrivileged) {
    return null;
  }

  const getDaysRemaining = () => {
    if (!trial_end_date) return 0;
    const now = new Date();
    const endDate = new Date(trial_end_date);
    const diffTime = endDate.getTime() - now.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return Math.max(0, diffDays);
  };

  const daysRemaining = getDaysRemaining();

  if (trial_expired) {
    return (
      <Card className="border-destructive bg-destructive/10 p-6 mb-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Clock className="h-6 w-6 text-destructive" />
            <div>
              <h3 className="font-semibold text-destructive">Trial Expired</h3>
              <p className="text-sm text-muted-foreground">
                Your free trial has ended. Upgrade to continue using premium features.
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => createCheckout('pro')}
            >
              <Crown className="h-4 w-4 mr-2" />
              Upgrade to Pro
            </Button>
            <Button
              variant="default"
              size="sm"
              onClick={() => createCheckout('plus')}
            >
              <Zap className="h-4 w-4 mr-2" />
              Upgrade to Plus
            </Button>
          </div>
        </div>
      </Card>
    );
  }

  if (is_trial && daysRemaining > 0) {
    return (
      <Card className={cn(
        "p-6 mb-6 border",
        daysRemaining <= 2 ? "border-warning bg-warning/10" : "border-primary bg-primary/10"
      )}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Crown className={cn(
              "h-6 w-6",
              daysRemaining <= 2 ? "text-warning" : "text-primary"
            )} />
            <div>
              <h3 className={cn(
                "font-semibold",
                daysRemaining <= 2 ? "text-warning" : "text-primary"
              )}>
                Free Trial Active - {daysRemaining} day{daysRemaining !== 1 ? 's' : ''} remaining
              </h3>
              <p className="text-sm text-muted-foreground">
                You're currently on a free trial of our premium features. 
                {daysRemaining <= 2 ? ' Upgrade now to continue after trial ends.' : ''}
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => createCheckout('pro')}
            >
              <Crown className="h-4 w-4 mr-2" />
              Upgrade to Pro
            </Button>
            <Button
              variant="default"
              size="sm"
              onClick={() => createCheckout('plus')}
            >
              <Zap className="h-4 w-4 mr-2" />
              Upgrade to Plus
            </Button>
          </div>
        </div>
      </Card>
    );
  }

  return null;
};