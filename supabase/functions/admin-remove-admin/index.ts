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
    // Service role client for admin operations
    const serviceClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    // User client for RPC calls (so auth.uid() works correctly)
    const authHeader = req.headers.get("Authorization")!;
    const token = authHeader.replace("Bearer ", "");
    const userClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_ANON_KEY") ?? "",
      {
        global: {
          headers: {
            Authorization: authHeader
          }
        }
      }
    );

    // Verify the calling user is authenticated
    const { data: { user } } = await serviceClient.auth.getUser(token);
    
    if (!user?.email) {
      throw new Error("User not authenticated");
    }

    const { userId } = await req.json();
    
    if (!userId) {
      throw new Error("User ID is required");
    }

    // Revoke admin role using the user client (so auth.uid() is set correctly)
    const { data, error } = await userClient.rpc('revoke_admin', {
      p_target_user_id: userId
    });

    if (error) {
      console.error(`[ADMIN-REMOVE-ADMIN] RPC Error:`, error);
      throw new Error(`Failed to revoke admin role: ${error.message}`);
    }

    console.log(`[ADMIN-REMOVE-ADMIN] Revoked admin role for user ${userId} by ${user.email}`);

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (error) {
    console.error("[ADMIN-REMOVE-ADMIN] Error:", error.message);
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});