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

    // Get all admin users
    const { data: adminUsers, error } = await supabaseClient
      .from('admin_users')
      .select('user_id, role, granted_at, granted_by')
      .order('granted_at', { ascending: false });

    if (error) throw error;

    // Get profile data for each admin user
    const admins = [];
    if (adminUsers && adminUsers.length > 0) {
      const userIds = adminUsers.map(admin => admin.user_id);
      
      const { data: profiles, error: profilesError } = await supabaseClient
        .from('profiles')
        .select('user_id, full_name, avatar_url, username')
        .in('user_id', userIds);

      if (profilesError) throw profilesError;

      // Combine admin and profile data
      for (const adminUser of adminUsers) {
        const profile = profiles?.find(p => p.user_id === adminUser.user_id);
        admins.push({
          user_id: adminUser.user_id,
          role: adminUser.role,
          granted_at: adminUser.granted_at,
          granted_by: adminUser.granted_by,
          profiles: profile ? {
            full_name: profile.full_name,
            avatar_url: profile.avatar_url,
            username: profile.username
          } : null
        });
      }
    }

    console.log(`[ADMIN-LIST-ADMINS] Listed ${admins?.length || 0} admins for user ${user.email}`);

    return new Response(JSON.stringify({ admins }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (error) {
    console.error("[ADMIN-LIST-ADMINS] Error:", error.message);
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});