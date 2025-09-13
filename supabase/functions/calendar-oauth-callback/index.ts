import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.55.0';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const url = new URL(req.url);
    const code = url.searchParams.get('code');
    const scope = url.searchParams.get('scope');
    const state = url.searchParams.get('state'); // This contains the user_id
    const error = url.searchParams.get('error');

    console.log('OAuth callback received:', { code: !!code, scope, state, error });

    if (error) {
      console.error('OAuth error:', error);
      return Response.redirect(`https://feahugamyuccmcrdrzgq.lovable.app/calendar?error=${error}`);
    }

    if (!code || !state) {
      console.error('Missing code or state parameter');
      return Response.redirect(`https://feahugamyuccmcrdrzgq.lovable.app/calendar?error=missing_params`);
    }

    const userId = state;

    // Exchange code for tokens
    const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        client_id: Deno.env.get('API_KEY')!,
        client_secret: Deno.env.get('GOOGLE_CLIENT_SECRET')!,
        code,
        grant_type: 'authorization_code',
        redirect_uri: 'https://feahugamyuccmcrdrzgq.supabase.co/functions/v1/calendar-oauth-callback',
      }),
    });

    if (!tokenResponse.ok) {
      const errorText = await tokenResponse.text();
      console.error('Token exchange failed:', errorText);
      return Response.redirect(`https://feahugamyuccmcrdrzgq.lovable.app/calendar?error=token_exchange_failed`);
    }

    const tokenData = await tokenResponse.json();
    console.log('Token exchange successful for user:', userId);

    // Store tokens securely in database
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceRoleKey);

    const expiryTs = new Date(Date.now() + (tokenData.expires_in * 1000)).toISOString();

    // Use encrypted token storage instead of plaintext integrations table
    const { error: tokenError } = await supabase.rpc('store_encrypted_google_token', {
      p_user_id: userId,
      p_access_token: tokenData.access_token,
      p_refresh_token: tokenData.refresh_token,
      p_token_type: tokenData.token_type || 'Bearer',
      p_scope: scope || tokenData.scope,
      p_expiry_ts: expiryTs
    });

    if (tokenError) {
      console.error('Token storage failed:', tokenError);
      return Response.redirect(`https://feahugamyuccmcrdrzgq.lovable.app/calendar?error=database_error`);
    }

    // Store integration metadata (without sensitive data) for tracking
    const { error: integrationError } = await supabase.rpc('store_encrypted_integration_config', {
      p_user_id: userId,
      p_service_name: 'google_calendar',
      p_service_config: {
        connected_at: new Date().toISOString(),
        scope: scope || tokenData.scope
      },
      p_is_active: true
    });

    if (integrationError) {
      console.error('Integration metadata storage failed:', integrationError);
      // Don't fail the whole process for metadata storage issues
    }

    console.log('Integration saved successfully for user:', userId);

    // Redirect back to calendar with success
    return Response.redirect(`https://feahugamyuccmcrdrzgq.lovable.app/calendar?connected=1`);
  } catch (error) {
    console.error('Error in calendar-oauth-callback:', error);
    return Response.redirect(`https://feahugamyuccmcrdrzgq.lovable.app/calendar?error=server_error`);
  }
});