import React, { createContext, useContext, useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthProvider';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';

type SubscriptionState = {
  subscribed: boolean;
  subscription_tier: string | null;
  subscription_end: string | null;
  is_trial: boolean;
  trial_end_date: string | null;
  trial_expired: boolean;
  access_type: string | null;
  loading: boolean;
  checkSubscription: () => Promise<void>;
  createCheckout: (plan?: string) => Promise<void>;
  createPayment: () => Promise<void>;
  openCustomerPortal: () => Promise<void>;
};

const SubscriptionContext = createContext<SubscriptionState>({
  subscribed: false,
  subscription_tier: null,
  subscription_end: null,
  is_trial: false,
  trial_end_date: null,
  trial_expired: false,
  access_type: null,
  loading: true,
  checkSubscription: async () => {},
  createCheckout: async () => {},
  createPayment: async () => {},
  openCustomerPortal: async () => {},
});

export const useSubscription = () => useContext(SubscriptionContext);

export const SubscriptionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading: authLoading } = useAuth();
  const [subscribed, setSubscribed] = useState(false);
  const [subscription_tier, setSubscriptionTier] = useState<string | null>(null);
  const [subscription_end, setSubscriptionEnd] = useState<string | null>(null);
  const [is_trial, setIsTrial] = useState(false);
  const [trial_end_date, setTrialEndDate] = useState<string | null>(null);
  const [trial_expired, setTrialExpired] = useState(false);
  const [access_type, setAccessType] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const checkSubscription = async () => {
    if (!user) {
      setSubscribed(false);
      setSubscriptionTier(null);
      setSubscriptionEnd(null);
      setIsTrial(false);
      setTrialEndDate(null);
      setTrialExpired(false);
      setAccessType(null);
      setLoading(false);
      return;
    }

    try {
      // Use the new secure function with enhanced security
      const { data, error: rpcError } = await supabase.rpc('get_my_subscription_status_secure');
      
      if (rpcError) throw rpcError;
      
      if (!data || data.length === 0) {
        // No subscription record found
        setSubscribed(false);
        setSubscriptionTier(null);
        setSubscriptionEnd(null);
        setIsTrial(false);
        setTrialEndDate(null);
        setTrialExpired(false);
        setAccessType('none');
      } else {
        const status = data[0];
        
        // Map the secure function response correctly to existing state structure
        setSubscribed(status.has_access || false);
        setSubscriptionTier(status.subscription_tier);
        setSubscriptionEnd(status.expires_at);
        setIsTrial(status.is_trial || false);
        setTrialEndDate(status.expires_at);
        
        // Determine if trial has expired
        const now = new Date();
        const expiresAt = status.expires_at ? new Date(status.expires_at) : null;
        const isTrialExpired = status.is_trial && expiresAt && now > expiresAt;
        setTrialExpired(isTrialExpired);
        
        // Use access_type directly from the secure RPC response
        setAccessType(status.access_type || 'none');
      }
    } catch (error) {
      console.error('Error checking subscription:', error);
      setSubscribed(false);
      setSubscriptionTier(null);
      setSubscriptionEnd(null);
      setIsTrial(false);
      setTrialEndDate(null);
      setTrialExpired(false);
      setAccessType(null);
    } finally {
      setLoading(false);
    }
  };

  const createCheckout = async (plan: string = 'pro') => {
    if (!user) {
      toast({
        title: "Authentication Required",
        description: "Please sign in to subscribe.",
        variant: "destructive",
      });
      return;
    }

    try {
      console.log('Creating checkout session for plan:', plan);
      const { data, error } = await supabase.functions.invoke('create-checkout', {
        body: { plan }
      });
      
      if (error) {
        console.error('Supabase function error:', error);
        throw error;
      }
      
      console.log('Checkout response:', data);
      
      if (data?.url) {
        console.log('Redirecting to Stripe checkout:', data.url);
        window.location.href = data.url;
      } else {
        throw new Error('No checkout URL received');
      }
    } catch (error) {
      console.error('Error creating checkout:', error);
      toast({
        title: "Checkout Error",
        description: "Failed to create checkout session. Please try again.",
        variant: "destructive",
      });
    }
  };

  const createPayment = async () => {
    if (!user) {
      toast({
        title: "Authentication Required",
        description: "Please sign in to purchase.",
        variant: "destructive",
      });
      return;
    }

    try {
      console.log('Creating payment session for lifetime plan...');
      const { data, error } = await supabase.functions.invoke('create-payment');
      
      if (error) {
        console.error('Supabase function error:', error);
        throw error;
      }
      
      console.log('Payment response:', data);
      
      if (data?.url) {
        console.log('Redirecting to Stripe payment:', data.url);
        window.location.href = data.url;
      } else {
        throw new Error('No payment URL received');
      }
    } catch (error) {
      console.error('Error creating payment:', error);
      toast({
        title: "Payment Error",
        description: "Failed to create payment session. Please try again.",
        variant: "destructive",
      });
    }
  };

  const openCustomerPortal = async () => {
    if (!user) {
      toast({
        title: "Authentication Required",
        description: "Please sign in to manage your subscription.",
        variant: "destructive",
      });
      return;
    }

    try {
      const { data, error } = await supabase.functions.invoke('customer-portal');
      
      if (error) throw error;
      
      if (data.url) {
        window.open(data.url, '_blank');
      }
    } catch (error) {
      console.error('Error opening customer portal:', error);
      toast({
        title: "Portal Error",
        description: "Failed to open customer portal. Please try again.",
        variant: "destructive",
      });
    }
  };

  // Check subscription on auth state changes
  useEffect(() => {
    if (!authLoading) {
      checkSubscription();
    }
  }, [user, authLoading]);

  // Auto-refresh subscription status every 5 minutes to reduce noise
  useEffect(() => {
    if (!user || authLoading) return;

    const interval = setInterval(() => {
      checkSubscription();
    }, 300000); // 5 minutes instead of 30 seconds

    return () => clearInterval(interval);
  }, [user, authLoading]);

  const value = {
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
    createPayment,
    openCustomerPortal,
  };

  return (
    <SubscriptionContext.Provider value={value}>
      {children}
    </SubscriptionContext.Provider>
  );
};
