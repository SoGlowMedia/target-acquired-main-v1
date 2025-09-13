import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    const authHeader = req.headers.get("Authorization")!;
    const token = authHeader.replace("Bearer ", "");
    const { data: { user } } = await supabaseClient.auth.getUser(token);
    
    if (!user?.email) {
      throw new Error("User not authenticated");
    }

    // Check if user is admin or owner
    const { data: adminCheck } = await supabaseClient.rpc('is_admin', { user_id_param: user.id });
    const { data: ownerCheck } = await supabaseClient.rpc('is_owner', { user_id_param: user.id });
    
    if (!adminCheck && !ownerCheck) {
      throw new Error("Access denied: Admin privileges required");
    }

    // Get all users with admin granted access (privileged members) - use safe view
    const { data: subscribers, error } = await supabaseClient
      .from('subscriber_status_safe')
      .select('user_id, admin_granted_access, updated_at')
      .eq('admin_granted_access', true)
      .order('updated_at', { ascending: false });

    if (error) throw error;

    // Get profile data for each user
    const privilegedUsers = [];
    if (subscribers && subscribers.length > 0) {
      const userIds = subscribers.map(sub => sub.user_id);
      
      const { data: profiles, error: profilesError } = await supabaseClient
        .from('profiles')
        .select('user_id, full_name, avatar_url, username')
        .in('user_id', userIds);

      if (profilesError) throw profilesError;

      // Combine subscriber and profile data (no email exposure)
      for (const subscriber of subscribers) {
        const profile = profiles?.find(p => p.user_id === subscriber.user_id);
        privilegedUsers.push({
          user_id: subscriber.user_id,
          email: '***@***.***', // No email exposure for security
          admin_granted_at: subscriber.updated_at, // Use updated_at instead
          admin_granted_by: null, // This info is not in the safe view
          profiles: profile ? {
            full_name: profile.full_name,
            avatar_url: profile.avatar_url,
            username: profile.username
          } : null
        });
      }
    }

    console.log(`[ADMIN-LIST-PRIVILEGED] Listed ${privilegedUsers?.length || 0} privileged users for user ${user.email}`);

    return new Response(JSON.stringify({ privilegedUsers }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (error) {
    console.error("[ADMIN-LIST-PRIVILEGED] Error:", error.message);
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});