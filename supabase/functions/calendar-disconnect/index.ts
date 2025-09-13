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
    // Get Supabase client and verify JWT
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    
    const supabase = createClient(supabaseUrl, supabaseAnonKey);
    const supabaseService = createClient(supabaseUrl, supabaseServiceKey);

    // Get JWT from Authorization header
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'No authorization header' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const jwt = authHeader.replace('Bearer ', '');
    const { data: { user }, error } = await supabase.auth.getUser(jwt);

    if (error || !user) {
      return new Response(JSON.stringify({ error: 'Invalid JWT' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    console.log('Disconnecting Google Calendar for user:', user.id);

    // Revoke Google tokens securely
    const { error: revokeError } = await supabaseService.rpc('revoke_google_oauth_tokens', {
      user_id_param: user.id
    });

    if (revokeError) {
      console.error('Error revoking Google tokens:', revokeError);
      // Continue with integration deactivation even if token revocation fails
    }

    // Deactivate integration metadata (no sensitive data stored here)
    const { error: updateError } = await supabaseService
      .from('integrations')
      .update({
        is_active: false,
        sync_status: 'disconnected',
        updated_at: new Date().toISOString()
      })
      .eq('user_id', user.id)
      .eq('service_name', 'google_calendar');

    if (updateError) {
      console.error('Error disconnecting integration:', updateError);
      return new Response(JSON.stringify({ error: 'Failed to disconnect' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Optionally, delete calendar events (or just mark them as inactive)
    const { error: deleteError } = await supabaseService
      .from('calendar_events')
      .delete()
      .eq('user_id', user.id)
      .eq('calendar_service', 'google');

    if (deleteError) {
      console.error('Error deleting calendar events:', deleteError);
      // Don't fail the whole operation for this
    }

    console.log('Google Calendar disconnected successfully');

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Error in calendar-disconnect:', error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});