import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const logStep = (step: string, details?: any) => {
  const detailsStr = details ? ` - ${JSON.stringify(details)}` : '';
  console.log(`[DELETE-ACCOUNT] ${step}${detailsStr}`);
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    logStep("Function started");

    // Use service role key for admin operations
    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      { auth: { persistSession: false } }
    );

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("No authorization header provided");
    logStep("Authorization header found");

    const token = authHeader.replace("Bearer ", "");
    const { data: userData, error: userError } = await supabaseClient.auth.getUser(token);
    if (userError) throw new Error(`Authentication error: ${userError.message}`);
    const user = userData.user;
    if (!user) throw new Error("User not authenticated");
    logStep("User authenticated", { userId: user.id, email: user.email });

    // Delete user's data in order (respecting foreign key constraints)
    logStep("Starting data deletion");

    // Delete focus sessions
    const { error: focusError } = await supabaseClient
      .from("focus_sessions")
      .delete()
      .eq("user_id", user.id);
    if (focusError) logStep("Error deleting focus sessions", focusError);
    else logStep("Focus sessions deleted");

    // Delete checklist items (through cascading milestones deletion)
    // Delete projects (will cascade to milestones and checklist items)
    const { error: projectsError } = await supabaseClient
      .from("projects")
      .delete()
      .eq("owner_id", user.id);
    if (projectsError) logStep("Error deleting projects", projectsError);
    else logStep("Projects deleted (with cascading data)");

    // Delete profile
    const { error: profileError } = await supabaseClient
      .from("profiles")
      .delete()
      .eq("user_id", user.id);
    if (profileError) logStep("Error deleting profile", profileError);
    else logStep("Profile deleted");

    // Delete avatar files from storage
    const { data: avatarFiles } = await supabaseClient.storage
      .from("avatars")
      .list(user.id);
      
    if (avatarFiles && avatarFiles.length > 0) {
      const filePaths = avatarFiles.map(file => `${user.id}/${file.name}`);
      const { error: storageError } = await supabaseClient.storage
        .from("avatars")
        .remove(filePaths);
      if (storageError) logStep("Error deleting avatar files", storageError);
      else logStep("Avatar files deleted");
    }

    // Finally delete the auth user (this will trigger any remaining cascades)
    const { error: deleteError } = await supabaseClient.auth.admin.deleteUser(user.id);
    if (deleteError) throw new Error(`Failed to delete user: ${deleteError.message}`);
    
    logStep("User account successfully deleted", { userId: user.id });

    return new Response(JSON.stringify({ success: true, message: "Account deleted successfully" }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    logStep("ERROR in delete-account", { message: errorMessage });
    return new Response(JSON.stringify({ error: errorMessage }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});