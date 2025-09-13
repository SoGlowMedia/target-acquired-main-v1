import React from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { useGoogleTokens } from '@/hooks/useGoogleTokens';
import { Shield, Trash2, CheckCircle, XCircle, Clock } from 'lucide-react';

export function GoogleTokenManager() {
  const {
    tokenStatus,
    loading,
    error,
    revokeTokens,
    hasActiveTokens,
    getTokenExpiry,
  } = useGoogleTokens();

  const activeTokensCount = tokenStatus.filter(token => token.status === 'active').length;
  const expiredTokensCount = tokenStatus.filter(token => token.status === 'expired').length;
  const tokenExpiry = getTokenExpiry();

  return (
    <Card className="max-w-2xl mx-auto">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Shield className="h-5 w-5" />
          Google OAuth Token Security Manager
        </CardTitle>
        <CardDescription>
          Securely manage your Google OAuth tokens. All operations are protected by Row Level Security (RLS).
        </CardDescription>
      </CardHeader>
      
      <CardContent className="space-y-6">
        {error && (
          <Alert variant="destructive">
            <XCircle className="h-4 w-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {/* Token Status Overview */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">Active Tokens</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center space-x-2">
                <CheckCircle className="h-4 w-4 text-green-600" />
                <span className="text-2xl font-bold">{activeTokensCount}</span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">Expired Tokens</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center space-x-2">
                <XCircle className="h-4 w-4 text-red-600" />
                <span className="text-2xl font-bold">{expiredTokensCount}</span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">Total Tokens</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center space-x-2">
                <Shield className="h-4 w-4 text-blue-600" />
                <span className="text-2xl font-bold">{tokenStatus.length}</span>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Token Expiry Information */}
        {tokenExpiry && (
          <Alert>
            <Clock className="h-4 w-4" />
            <AlertDescription>
              Your Google OAuth tokens will expire on{' '}
              <strong>{tokenExpiry.toLocaleDateString()}</strong> at{' '}
              <strong>{tokenExpiry.toLocaleTimeString()}</strong>
            </AlertDescription>
          </Alert>
        )}

        {/* Token List */}
        {tokenStatus.length > 0 && (
          <div className="space-y-3">
            <h3 className="text-lg font-semibold">Your Google Tokens</h3>
            {tokenStatus.map((token, index) => (
              <Card key={index} className="border-l-4 border-l-blue-500">
                <CardContent className="pt-4">
                  <div className="flex items-center justify-between">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <Badge variant={token.status === 'active' ? 'default' : 'secondary'}>
                          {token.status}
                        </Badge>
                        <span className="text-sm font-medium">{token.token_type}</span>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Token Preview: <code>{token.token_preview}</code>
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Scope: {token.scope}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Created: {new Date(token.created_at).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="text-right text-xs text-muted-foreground">
                      Expires: {new Date(token.expiry_ts).toLocaleString()}
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {tokenStatus.length === 0 && !loading && (
          <Alert>
            <CheckCircle className="h-4 w-4" />
            <AlertDescription>
              No Google OAuth tokens found. Connect your Google account through the Calendar integration to see tokens here.
            </AlertDescription>
          </Alert>
        )}

        {/* Security Actions */}
        <div className="space-y-4">
          <h3 className="text-lg font-semibold">Security Actions</h3>
          
            <Button
              variant="destructive"
              onClick={revokeTokens}
              disabled={loading || !hasActiveTokens()}
              className="flex items-center gap-2 w-full"
            >
              <Trash2 className="h-4 w-4" />
              {loading ? 'Revoking...' : 'Revoke All Tokens'}
            </Button>

          <Alert>
            <Shield className="h-4 w-4" />
            <AlertDescription>
              <strong>Security Enhanced:</strong> All token operations use end-to-end encryption and Row Level Security. 
              Token cleanup is now automatic for improved security. You can only revoke your own tokens.
            </AlertDescription>
          </Alert>
        </div>
      </CardContent>
    </Card>
  );
}