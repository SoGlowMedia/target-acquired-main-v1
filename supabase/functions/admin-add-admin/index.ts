import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

serve(async (req) => {
  console.log(`[ADMIN-ADD-ADMIN] Request received: ${req.method} ${req.url}`);
  
  if (req.method === "OPTIONS") {
    console.log("[ADMIN-ADD-ADMIN] CORS preflight handled");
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
    
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    
    if (!supabaseUrl || !anonKey) {
      console.error("[ADMIN-ADD-ADMIN] Missing environment variables:", { 
        hasUrl: !!supabaseUrl, 
        hasAnonKey: !!anonKey 
      });
      throw new Error("Missing required environment variables");
    }
    
    const userClient = createClient(supabaseUrl, anonKey, {
      global: {
        headers: {
          Authorization: authHeader
        }
      }
    });

    // Verify the calling user is authenticated
    const { data: { user } } = await serviceClient.auth.getUser(token);
    
    if (!user?.email) {
      throw new Error("User not authenticated");
    }

    const { email, role } = await req.json();
    
    if (!email || !role) {
      throw new Error("Email and role are required");
    }

    if (!['owner', 'admin', 'privileged_member'].includes(role)) {
      throw new Error("Invalid role");
    }

    // Find the target user by email (case-insensitive)
    const { data: users } = await serviceClient.auth.admin.listUsers();
    const targetUser = users.users.find(u => 
      u.email?.toLowerCase() === email.toLowerCase()
    );

    if (!targetUser) {
      console.log(`[ADMIN-ADD-ADMIN] User not found: ${email}`);
      return new Response(JSON.stringify({ 
        error: "No user found with this email. Invite them to sign up first.",
        code: "USER_NOT_FOUND" 
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 404,
      });
    }

    // Grant admin role using the user client (so auth.uid() is set correctly)
    console.log(`[ADMIN-ADD-ADMIN] Calling grant_admin RPC with:`, {
      target_user_id: targetUser.id,
      target_email: email.toLowerCase(),
      role: role
    });
    
    const { data, error } = await userClient.rpc('grant_admin', {
      p_target_user_id: targetUser.id,
      p_target_email: email.toLowerCase(),
      p_role: role
    });

    if (error) {
      console.error(`[ADMIN-ADD-ADMIN] RPC Error:`, {
        error,
        code: error.code,
        message: error.message,
        details: error.details,
        hint: error.hint
      });
      throw new Error(`Failed to grant admin role: ${error.message}`);
    }
    
    console.log(`[ADMIN-ADD-ADMIN] RPC Success:`, data);

    // If granting privileged_member role, also grant free access using service role
    if (role === 'privileged_member') {
      console.log(`[ADMIN-ADD-ADMIN] Granting free access for privileged member`);
      
      const { data: accessData, error: accessError } = await serviceClient.rpc('admin_grant_free_access', {
        p_target_user_id: targetUser.id,
        p_target_email: email.toLowerCase()
      });

      if (accessError) {
        console.error(`[ADMIN-ADD-ADMIN] Failed to grant free access:`, {
          error: accessError,
          code: accessError.code,
          message: accessError.message,
          details: accessError.details,
          hint: accessError.hint
        });
        // Don't fail the entire operation, just log the warning
        console.warn(`[ADMIN-ADD-ADMIN] Admin role granted but free access failed - admin can manually grant access later`);
      } else {
        console.log(`[ADMIN-ADD-ADMIN] Free access granted successfully:`, accessData);
      }
    }

    console.log(`[ADMIN-ADD-ADMIN] Granted ${role} role to ${email} by ${user.email}`);

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (error) {
    console.error("[ADMIN-ADD-ADMIN] Error:", error.message);
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});