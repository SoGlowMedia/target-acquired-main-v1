import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthProvider';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Loader2, CheckCircle, AlertCircle } from 'lucide-react';

export default function AuthCallback() {
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [message, setMessage] = useState('Verifying your email...');
  const { user } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    // Handle the email verification callback
    const handleCallback = () => {
      // Check for error parameters in URL
      const urlParams = new URLSearchParams(window.location.search);
      const error = urlParams.get('error');
      const errorDescription = urlParams.get('error_description');

      if (error) {
        setStatus('error');
        setMessage(errorDescription || 'Email verification failed. Please try again.');
        return;
      }

      // If we have a user, verification was successful
      if (user) {
        setStatus('success');
        setMessage('Email verified successfully! Redirecting to dashboard...');
        setTimeout(() => {
          navigate('/', { replace: true });
        }, 2000);
      } else {
        // Still waiting for auth state to update
        setMessage('Completing verification...');
      }
    };

    handleCallback();
  }, [user, navigate]);

  // Monitor user state changes
  useEffect(() => {
    if (user && status === 'loading') {
      setStatus('success');
      setMessage('Email verified successfully! Redirecting to dashboard...');
      setTimeout(() => {
        navigate('/', { replace: true });
      }, 2000);
    }
  }, [user, status, navigate]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-subtle px-4">
      <Card className="w-full max-w-md shadow-elegant border-primary/10">
        <CardHeader className="text-center">
          <div className="flex items-center justify-center gap-2 mb-4">
            <img 
              src="/lovable-uploads/e5a3f4d0-28d9-4e6c-8cd3-bbb6ce244047.png" 
              alt="Target Acquired Logo" 
              className="h-10 w-10 drop-shadow-lg"
            />
            <span className="text-2xl font-bold bg-gradient-brand bg-clip-text text-transparent">Target Acquired</span>
          </div>
          <CardTitle className="text-xl">Email Verification</CardTitle>
        </CardHeader>
        <CardContent className="text-center">
          {status === 'loading' && (
            <div className="space-y-4">
              <Loader2 className="h-8 w-8 animate-spin mx-auto text-primary" />
              <p className="text-muted-foreground">{message}</p>
            </div>
          )}
          
          {status === 'success' && (
            <Alert className="border-green-200 bg-green-50">
              <CheckCircle className="h-4 w-4 text-green-600" />
              <AlertDescription className="text-green-800">{message}</AlertDescription>
            </Alert>
          )}
          
          {status === 'error' && (
            <div className="space-y-4">
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>{message}</AlertDescription>
              </Alert>
              <p className="text-sm text-muted-foreground">
                You can close this page and{' '}
                <a href="/auth" className="text-primary hover:underline">
                  try signing in again
                </a>
                .
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}