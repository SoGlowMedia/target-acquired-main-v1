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

    const { email } = await req.json();
    
    if (!email) {
      throw new Error("Email is required");
    }

    // Check if caller is admin or owner
    const { data: isAdminData, error: adminError } = await supabaseClient.rpc('is_admin', { 
      user_id_param: user.id 
    });
    const { data: isOwnerData, error: ownerError } = await supabaseClient.rpc('is_owner', { 
      user_id_param: user.id 
    });

    if (adminError || ownerError) {
      throw new Error("Failed to verify admin privileges");
    }

    if (!isAdminData && !isOwnerData) {
      throw new Error("Access denied: Admin privileges required");
    }

    // Check if user already exists
    const { data: users } = await supabaseClient.auth.admin.listUsers();
    const existingUser = users.users.find(u => u.email === email);

    if (existingUser) {
      return new Response(JSON.stringify({ 
        error: "User already has an account. Use Grant Access instead.",
        code: "USER_EXISTS" 
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 400,
      });
    }

    // Send invitation
    const { data: inviteData, error: inviteError } = await supabaseClient.auth.admin.inviteUserByEmail(email);

    if (inviteError) {
      console.error("[ADMIN-INVITE-USER] Invite error:", inviteError);
      throw new Error(`Failed to send invitation: ${inviteError.message}`);
    }

    console.log(`[ADMIN-INVITE-USER] Invitation sent to ${email} by ${user.email}`);

    return new Response(JSON.stringify({ 
      success: true, 
      message: "Invitation sent successfully" 
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (error) {
    console.error("[ADMIN-INVITE-USER] Error:", error.message);
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});