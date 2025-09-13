
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Create Supabase client using anon key (for user authentication)
    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_ANON_KEY") ?? ""
    );

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      throw new Error("No authorization header provided");
    }

    const token = authHeader.replace("Bearer ", "");
    const { data: userData, error: userError } = await supabaseClient.auth.getUser(token);
    if (userError) throw new Error(`Authentication error: ${userError.message}`);
    const user = userData.user;
    if (!user?.id) throw new Error("User not authenticated");

    console.log(`[GET-SUBSCRIPTION-STATUS] Checking status for user: ${user.id}`);

    // Use the secure, auth-scoped function that only returns the current user's data
    const { data: statusData, error: statusError } = await supabaseClient
      .rpc('get_my_subscription_status');

    if (statusError) {
      console.error(`[GET-SUBSCRIPTION-STATUS] Error: ${statusError.message}`);
      throw statusError;
    }

    // Return the secure, non-sensitive data
    const result = statusData && statusData.length > 0 ? statusData[0] : {
      has_access: false,
      access_type: null,
      expires_at: null,
      subscription_tier: null,
      is_trial: false
    };

    console.log(`[GET-SUBSCRIPTION-STATUS] Returning status:`, result);

    return new Response(JSON.stringify({
      has_subscription: result.has_access,
      subscription_tier: result.subscription_tier,
      subscription_end: result.expires_at,
      is_trial: result.is_trial,
      trial_end_date: result.is_trial ? result.expires_at : null,
      trial_expired: !result.has_access && result.access_type === 'trial_expired',
      access_type: result.access_type
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error(`[GET-SUBSCRIPTION-STATUS] Error: ${errorMessage}`);
    
    return new Response(JSON.stringify({ 
      error: "Failed to get subscription status",
      details: errorMessage 
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});
