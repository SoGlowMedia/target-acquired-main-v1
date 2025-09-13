import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const logStep = (step: string, details?: any) => {
  const detailsStr = details ? ` - ${JSON.stringify(details)}` : '';
  console.log(`[ADMIN-GRANT-ACCESS] ${step}${detailsStr}`);
};

serve(async (req) => {
  console.log(`[ADMIN-GRANT-ACCESS] Request received: ${req.method} ${req.url}`);
  
  if (req.method === "OPTIONS") {
    console.log("[ADMIN-GRANT-ACCESS] CORS preflight handled");
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  
  if (!supabaseUrl || !serviceRoleKey) {
    console.error("[ADMIN-GRANT-ACCESS] Missing environment variables:", { 
      hasUrl: !!supabaseUrl, 
      hasServiceKey: !!serviceRoleKey 
    });
    return new Response(JSON.stringify({ error: "Server configuration error" }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }

  const supabaseClient = createClient(supabaseUrl, serviceRoleKey, { 
    auth: { persistSession: false } 
  });

  try {
    logStep("Function started");

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("No authorization header provided");
    
    const token = authHeader.replace("Bearer ", "");
    const { data: userData, error: userError } = await supabaseClient.auth.getUser(token);
    if (userError) throw new Error(`Authentication error: ${userError.message}`);
    const adminUser = userData.user;
    if (!adminUser?.email) throw new Error("User not authenticated or email not available");
    logStep("Admin user authenticated", { userId: adminUser.id, email: adminUser.email });

    // Check if caller is admin using proper admin system
    const { data: isAdmin, error: adminCheckError } = await supabaseClient.rpc('is_admin', {
      user_id_param: adminUser.id
    });
    
    if (adminCheckError) {
      throw new Error(`Error checking admin status: ${adminCheckError.message}`);
    }
    
    if (!isAdmin) {
      throw new Error("Only administrators can grant free access");
    }
    logStep("Admin privileges verified");

    const { email: targetEmail } = await req.json();
    if (!targetEmail) {
      throw new Error("Target email is required");
    }
    logStep("Target email received", { targetEmail });

    // Find the target user by email
    const { data: authUsers, error: authError } = await supabaseClient.auth.admin.listUsers({
      filter: `email.eq.${targetEmail}`
    });

    if (authError) {
      throw new Error(`Error finding user: ${authError.message}`);
    }

    if (!authUsers.users || authUsers.users.length === 0) {
      throw new Error(`User with email ${targetEmail} not found`);
    }

    const targetUser = authUsers.users[0];
    logStep("Target user found", { userId: targetUser.id, email: targetUser.email });

    // Use the database function to grant access
    console.log(`[ADMIN-GRANT-ACCESS] Calling admin_grant_free_access with:`, {
      target_user_id: targetUser.id,
      target_email: targetUser.email
    });
    
    const { data: grantResult, error: grantError } = await supabaseClient.rpc('admin_grant_free_access', {
      p_target_user_id: targetUser.id,
      p_target_email: targetUser.email
    });

    if (grantError) {
      console.error(`[ADMIN-GRANT-ACCESS] Grant Error:`, {
        error: grantError,
        code: grantError.code,
        message: grantError.message,
        details: grantError.details,
        hint: grantError.hint
      });
      throw new Error(`Error granting access: ${grantError.message}`);
    }
    
    console.log(`[ADMIN-GRANT-ACCESS] Grant Success:`, grantResult);

    if (grantResult) {
      logStep("Free access granted successfully");
      return new Response(JSON.stringify({ 
        success: true, 
        message: `Free access granted to ${targetEmail}` 
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200,
      });
    } else {
      throw new Error("Failed to grant access");
    }

  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    logStep("ERROR in admin-grant-access", { message: errorMessage });
    return new Response(JSON.stringify({ 
      success: false, 
      error: errorMessage 
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});