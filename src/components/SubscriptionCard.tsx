
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useSubscription } from '@/contexts/SubscriptionProvider';
import { Crown, CreditCard, RefreshCw, Clock, Shield, Zap } from 'lucide-react';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';

export function SubscriptionCard() {
  const { 
    subscribed, 
    subscription_tier, 
    subscription_end, 
    is_trial,
    trial_end_date,
    trial_expired,
    access_type,
    loading, 
    checkSubscription, 
    createCheckout, 
    openCustomerPortal 
  } = useSubscription();

  if (loading) {
    return (
      <Card>
        <CardContent className="p-6">
          <div className="flex items-center space-x-4">
            <RefreshCw className="h-5 w-5 animate-spin" />
            <span className="text-muted-foreground">Checking subscription status...</span>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between">
          <span>Subscription Status</span>
          <Button
            variant="outline"
            size="sm"
            onClick={checkSubscription}
            disabled={loading}
          >
            <RefreshCw className={cn("h-4 w-4 mr-2", loading && "animate-spin")} />
            Refresh
          </Button>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {trial_expired ? (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-destructive">
              <Clock className="h-5 w-5" />
              <span className="font-medium">Trial Expired</span>
            </div>
            <p className="text-sm text-muted-foreground">
              Your free trial has ended. Choose a plan below to continue using premium features.
            </p>
            <div className="grid gap-3">
              <Button onClick={() => createCheckout('pro')} variant="outline">
                <Crown className="h-4 w-4 mr-2" />
                Upgrade to Pro - $7.99/month
              </Button>
              <Button onClick={() => createCheckout('plus')}>
                <Zap className="h-4 w-4 mr-2" />
                Upgrade to Plus - $14.99/month
              </Button>
            </div>
          </div>
        ) : is_trial ? (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-primary">
              <Crown className="h-5 w-5" />
              <span className="font-medium">Free Trial Active</span>
            </div>
            <p className="text-sm text-muted-foreground">
              Trial expires: {trial_end_date ? new Date(trial_end_date).toLocaleDateString() : 'Unknown'}
            </p>
            <p className="text-xs text-muted-foreground">
              Upgrade anytime to continue after your trial ends.
            </p>
            <div className="grid gap-3">
              <Button onClick={() => createCheckout('pro')} variant="outline">
                <Crown className="h-4 w-4 mr-2" />
                Upgrade to Pro - $7.99/month
              </Button>
              <Button onClick={() => createCheckout('plus')}>
                <Zap className="h-4 w-4 mr-2" />
                Upgrade to Plus - $14.99/month
              </Button>
            </div>
          </div>
        ) : access_type === 'admin_grant' ? (
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-primary">
              <Shield className="h-5 w-5" />
              <span className="font-medium">Admin Access Granted</span>
            </div>
            <p className="text-sm text-muted-foreground">
              You have been granted free access by an administrator.
            </p>
          </div>
        ) : access_type === 'privileged' ? (
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-primary">
              <Shield className="h-5 w-5" />
              <span className="font-medium">Privileged Access</span>
            </div>
            <p className="text-sm text-muted-foreground">
              You have privileged access to all premium features.
            </p>
          </div>
        ) : subscribed ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Current Plan:</span>
              <Badge variant="default" className="bg-primary">
                {subscription_tier} Plan
              </Badge>
            </div>
            
            {subscription_end && (
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Renews:</span>
                <span className="text-sm font-medium">
                  {format(new Date(subscription_end), 'MMM dd, yyyy')}
                </span>
              </div>
            )}
            
            <Button 
              variant="outline" 
              className="w-full" 
              onClick={openCustomerPortal}
            >
              <CreditCard className="mr-2 h-4 w-4" />
              Manage Subscription
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Upgrade to Premium for unlimited access to all features.
            </p>
            
            <div className="space-y-2">
              <div className="bg-muted/50 rounded-lg p-3 text-xs">
                <div className="font-medium mb-1">Premium includes:</div>
                <ul className="space-y-1 text-muted-foreground">
                  <li>• Unlimited focus sessions</li>
                  <li>• Advanced analytics</li>
                  <li>• Custom project templates</li>
                  <li>• Priority support</li>
                </ul>
              </div>
              
              <Button 
                className="w-full" 
                onClick={() => createCheckout('pro')}
              >
                <Crown className="mr-2 h-4 w-4" />
                Upgrade to Pro - $7.99/month
              </Button>
              
              <p className="text-xs text-center text-muted-foreground">
                Choose a plan to continue using premium features.
              </p>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
