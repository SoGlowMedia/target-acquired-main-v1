
import { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthProvider';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';

type SecureSubscriptionState = {
  has_access: boolean;
  access_type: string | null;
  expires_at: string | null;
  subscription_tier: string | null;
  is_trial: boolean;
  loading: boolean;
  error: string | null;
  checkSubscription: () => Promise<void>;
};

export function useSecureSubscription(): SecureSubscriptionState {
  const { user, loading: authLoading } = useAuth();
  const [has_access, setHasAccess] = useState(false);
  const [access_type, setAccessType] = useState<string | null>(null);
  const [expires_at, setExpiresAt] = useState<string | null>(null);
  const [subscription_tier, setSubscriptionTier] = useState<string | null>(null);
  const [is_trial, setIsTrial] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const checkSubscription = async () => {
    if (!user) {
      setHasAccess(false);
      setAccessType(null);
      setExpiresAt(null);
      setSubscriptionTier(null);
      setIsTrial(false);
      setLoading(false);
      setError(null);
      return;
    }

    try {
      setLoading(true);
      setError(null);
      
      // Use the new secure function with enhanced security validation
      const { data, error: rpcError } = await supabase.rpc('get_my_subscription_status_secure');
      
      if (rpcError) {
        console.error('Error checking subscription:', rpcError);
        throw rpcError;
      }

      // Handle the case where no subscription record exists
      if (!data || data.length === 0) {
        setHasAccess(false);
        setAccessType('none');
        setExpiresAt(null);
        setSubscriptionTier(null);
        setIsTrial(false);
      } else {
        const status = data[0];
        
        // Map the secure function response fields directly
        const hasAccess = status.has_access || false;
        const isTrial = status.is_trial || false;
        const accessType = status.access_type || 'none';
        const expiresAt = status.expires_at;
        
        setHasAccess(hasAccess);
        setAccessType(accessType);
        setExpiresAt(expiresAt);
        setSubscriptionTier(status.subscription_tier || null);
        setIsTrial(isTrial);
      }
    } catch (error) {
      console.error('Error checking subscription:', error);
      setError(error instanceof Error ? error.message : 'Unknown error');
      setHasAccess(false);
      setAccessType(null);
      setExpiresAt(null);
      setSubscriptionTier(null);
      setIsTrial(false);
    } finally {
      setLoading(false);
    }
  };

  // Check subscription on auth state changes
  useEffect(() => {
    if (!authLoading) {
      checkSubscription();
    }
  }, [user, authLoading]);

  // Auto-refresh subscription status every 5 minutes
  useEffect(() => {
    if (!user || authLoading) return;

    const interval = setInterval(() => {
      checkSubscription();
    }, 300000); // 5 minutes

    return () => clearInterval(interval);
  }, [user, authLoading]);

  return {
    has_access,
    access_type,
    expires_at,
    subscription_tier,
    is_trial,
    loading,
    error,
    checkSubscription,
  };
}
