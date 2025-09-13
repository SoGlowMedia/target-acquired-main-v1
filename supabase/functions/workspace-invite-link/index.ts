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
    
    const supabase = createClient(supabaseUrl, supabaseAnonKey);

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

    // Parse request body
    const body = await req.json();
    const { workspaceId, role } = body;

    if (!workspaceId || !role) {
      return new Response(JSON.stringify({ error: 'Missing required fields' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Validate role
    if (!['viewer', 'editor', 'admin'].includes(role)) {
      return new Response(JSON.stringify({ error: 'Invalid role' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    console.log('Generating invite link for workspace:', { workspaceId, role, userId: user.id });

    // Use secure function to create workspace invite with built-in security checks
    // This handles admin verification, rate limiting, audit logging, and secure invite creation
    const { data: inviteResult, error: inviteError } = await supabase
      .rpc('create_workspace_invite_secure', {
        p_workspace_id: workspaceId,
        p_email: '', // Empty email for invite links (anonymous invites)
        p_role: role
      });

    if (inviteError) {
      console.error('Error creating secure invite:', inviteError);
      // Handle specific error types for better user feedback
      if (inviteError.message.includes('Rate limit exceeded')) {
        return new Response(JSON.stringify({ error: 'Too many invite requests. Please wait before creating more invites.' }), {
          status: 429,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      if (inviteError.message.includes('Access denied')) {
        return new Response(JSON.stringify({ error: 'Insufficient permissions to create invites' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ error: 'Failed to create invite link' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Use secure function to get the invite token with owner verification
    const { data: token, error: tokenError } = await supabase
      .rpc('get_workspace_invite_token_secure', {
        p_workspace_id: workspaceId,
        p_invite_id: inviteResult
      });

    if (tokenError) {
      console.error('Error retrieving invite token:', tokenError);
      if (tokenError.message.includes('Access denied')) {
        return new Response(JSON.stringify({ error: 'Only workspace owners can generate invite links' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ error: 'Failed to retrieve invite token' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    console.log('Invite link generated successfully');

    return new Response(JSON.stringify({ token }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Error in workspace-invite-link:', error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});