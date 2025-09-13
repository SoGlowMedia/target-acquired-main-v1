import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.55.0';

const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
const supabaseServiceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

const supabase = createClient(supabaseUrl, supabaseServiceRoleKey);

interface GoogleTokens {
  access_token: string;
  refresh_token: string;
  scope: string;
  expiry_date: number;
}

export async function getValidAccessToken(userId: string): Promise<string | null> {
  try {
    // First try to get decrypted tokens from google_tokens table
    const { data: tokenData, error: tokenError } = await supabase.rpc('get_decrypted_google_tokens', {
      p_user_id: userId
    });

    if (tokenData && tokenData.length > 0) {
      const tokens = tokenData[0];
      
      // Check if token is still valid (expires in 5 minutes or less)
      const now = Date.now();
      const expiry = new Date(tokens.expiry_ts).getTime();
      const expiresIn = (expiry - now) / 1000; // seconds until expiry
      
      if (expiresIn > 300) { // More than 5 minutes left
        return tokens.access_token;
      }

      // Token is expired or about to expire, refresh it
      console.log('Refreshing Google access token for user:', userId);
      
      const refreshResponse = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          client_id: Deno.env.get('GOOGLE_CAL_CLIENT_ID')!,
          client_secret: Deno.env.get('GOOGLE_CLIENT_SECRET')!,
          refresh_token: tokens.refresh_token,
          grant_type: 'refresh_token',
        }),
      });

      if (!refreshResponse.ok) {
        console.error('Failed to refresh token:', await refreshResponse.text());
        return null;
      }

      const refreshData = await refreshResponse.json();
      
      // Store refreshed tokens using secure encrypted storage
      const expiryTs = new Date(now + (refreshData.expires_in * 1000)).toISOString();
      const { error: storeError } = await supabase.rpc('store_encrypted_google_token', {
        p_user_id: userId,
        p_access_token: refreshData.access_token,
        p_refresh_token: refreshData.refresh_token || tokens.refresh_token,
        p_token_type: refreshData.token_type || tokens.token_type,
        p_scope: refreshData.scope || tokens.scope,
        p_expiry_ts: expiryTs
      });

      if (storeError) {
        console.error('Failed to store refreshed encrypted tokens:', storeError);
        return null;
      }

      return refreshData.access_token;
    }

    // No tokens found in secure storage
    console.log('No Google tokens found for user:', userId);
    return null;
  } catch (error) {
    console.error('Error in getValidAccessToken:', error);
    return null;
  }
}