import { serve } from "https://deno.land/std@0.190.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

serve(async (req) => {
  console.log(`[ADMIN-PING] Request received: ${req.method} ${req.url}`);
  
  if (req.method === "OPTIONS") {
    console.log("[ADMIN-PING] CORS preflight handled");
    return new Response(null, { headers: corsHeaders });
  }

  try {
    console.log("[ADMIN-PING] Processing ping request");
    
    return new Response(JSON.stringify({ 
      ok: true, 
      timestamp: new Date().toISOString(),
      message: "Edge functions are reachable"
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (error) {
    console.error("[ADMIN-PING] Error:", error.message);
    return new Response(JSON.stringify({ 
      error: error.message,
      ok: false 
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});