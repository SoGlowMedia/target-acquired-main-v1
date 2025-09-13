
import { useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useSubscription } from '@/contexts/SubscriptionProvider';
import { CheckCircle, Home, Timer } from 'lucide-react';

export default function SubscriptionSuccess() {
  const navigate = useNavigate();
  const { checkSubscription } = useSubscription();

  useEffect(() => {
    // Refresh subscription status when landing on this page
    checkSubscription();
  }, [checkSubscription]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4">
      <Card className="w-full max-w-md text-center">
        <CardHeader>
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-green-100">
            <CheckCircle className="h-10 w-10 text-green-600" />
          </div>
          <CardTitle className="text-2xl">Welcome to Premium!</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="space-y-2">
            <p className="text-muted-foreground">
              Your subscription has been activated successfully. You now have access to all premium features!
            </p>
            <div className="bg-muted/50 rounded-lg p-4 text-sm">
              <p className="font-medium">Premium Features Unlocked:</p>
              <ul className="mt-2 space-y-1 text-left text-muted-foreground">
                <li>• Unlimited focus sessions</li>
                <li>• Advanced analytics & reports</li>
                <li>• Custom project templates</li>
                <li>• Priority support</li>
              </ul>
            </div>
          </div>
          
          <div className="space-y-3">
            <Link to="/focus" className="block">
              <Button className="w-full" size="lg">
                <Timer className="mr-2 h-5 w-5" />
                Start Your First Premium Session
              </Button>
            </Link>
            
            <Link to="/">
              <Button variant="outline" className="w-full">
                <Home className="mr-2 h-4 w-4" />
                Go to Dashboard
              </Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
