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

    // SECURITY: Create a user client to verify admin privileges
    const userClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_ANON_KEY") ?? "",
      {
        global: {
          headers: { Authorization: authHeader }
        }
      }
    );

    // Verify the caller has admin or owner privileges
    const { data: isAdmin, error: adminError } = await userClient.rpc('is_admin', { user_id_param: user.id });
    const { data: isOwner, error: ownerError } = await userClient.rpc('is_owner', { user_id_param: user.id });

    if (adminError || ownerError || (!isAdmin && !isOwner)) {
      console.error("[ADMIN-REVOKE-ACCESS] Unauthorized access attempt:", {
        userId: user.id,
        email: user.email,
        isAdmin,
        isOwner,
        adminError: adminError?.message,
        ownerError: ownerError?.message
      });
      return new Response(JSON.stringify({ error: 'Access denied: Admin or owner privileges required' }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 403,
      });
    }

    const { userId } = await req.json();
    
    if (!userId) {
      throw new Error("User ID is required");
    }

    console.log(`[ADMIN-REVOKE-ACCESS] Authorized admin operation by ${user.email} for user ${userId}`);

    // Revoke access using the new secure admin function
    const { error: revokeError } = await supabaseClient.rpc('admin_revoke_free_access_secure', {
      p_target_user_id: userId
    });

    if (revokeError) throw revokeError;

    console.log(`[ADMIN-REVOKE-ACCESS] Revoked free access for user ${userId} by ${user.email}`);

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (error) {
    console.error("[ADMIN-REVOKE-ACCESS] Error:", error.message);
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});