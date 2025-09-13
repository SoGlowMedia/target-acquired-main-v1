import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';

interface GoogleToken {
  user_id: string;
  access_token: string;
  refresh_token: string;
  expiry_ts: string;
  scope: string;
  token_type: string;
  created_at: string;
  updated_at: string;
}

interface GoogleTokenStatus {
  user_id: string;
  token_type: string;
  scope: string;
  created_at: string;
  updated_at: string;
  expiry_ts: string;
  status: 'active' | 'expired';
  token_preview: string;
}

export function useGoogleTokens() {
  const [tokens, setTokens] = useState<GoogleToken[]>([]);
  const [tokenStatus, setTokenStatus] = useState<GoogleTokenStatus[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { toast } = useToast();

  // Note: fetchTokens function removed for security - use fetchTokenStatus instead

  // Fetch token status using secure function (no sensitive data exposed)
  const fetchTokenStatus = async () => {
    try {
      setLoading(true);
      setError(null);

      const { data, error: fetchError } = await supabase
        .rpc('get_google_token_status');

      if (fetchError) {
        throw fetchError;
      }

      // Transform to match existing interface (without token_preview for security)
      const statusData: GoogleTokenStatus[] = (data || []).map(token => ({
        user_id: token.user_id,
        token_type: token.token_type,
        scope: token.scope,
        created_at: token.created_at,
        updated_at: token.updated_at,
        expiry_ts: token.expiry_ts,
        status: token.status as 'active' | 'expired',
        token_preview: '***', // Hidden for security
      }));

      setTokenStatus(statusData);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to fetch token status';
      setError(errorMessage);
      console.error('Error fetching token status:', err);
    } finally {
      setLoading(false);
    }
  };

  // Securely revoke all Google OAuth tokens for the current user
  const revokeTokens = async () => {
    try {
      setLoading(true);
      setError(null);

      const { data, error: revokeError } = await supabase
        .rpc('revoke_google_oauth_tokens');

      if (revokeError) {
        throw revokeError;
      }

      if (data) {
        toast({
          title: 'Success',
          description: 'Google OAuth tokens have been revoked successfully.',
        });

        // Refresh the token list
        await fetchTokenStatus();
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to revoke tokens';
      setError(errorMessage);
      toast({
        title: 'Error',
        description: errorMessage,
        variant: 'destructive',
      });
      console.error('Error revoking tokens:', err);
    } finally {
      setLoading(false);
    }
  };

  // Clean up expired tokens (restricted to service role for security)
  const cleanupExpiredTokens = async () => {
    setError('Cleanup function restricted for security. Tokens are automatically cleaned up by the system.');
    toast({
      title: 'Access Restricted',
      description: 'Token cleanup is now handled automatically for security.',
      variant: 'destructive',
    });
  };

  // Check if user has active Google tokens
  const hasActiveTokens = () => {
    return tokenStatus.some(token => token.status === 'active');
  };

  // Get token expiry information
  const getTokenExpiry = () => {
    const activeToken = tokenStatus.find(token => token.status === 'active');
    if (activeToken) {
      return new Date(activeToken.expiry_ts);
    }
    return null;
  };

  useEffect(() => {
    fetchTokenStatus();
  }, []);

  return {
    tokens: [], // Deprecated for security
    tokenStatus,
    loading,
    error,
    fetchTokenStatus,
    revokeTokens,
    cleanupExpiredTokens,
    hasActiveTokens,
    getTokenExpiry,
  };
}