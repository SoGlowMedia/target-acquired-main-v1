// /supabase/functions/google-oauth/index.ts
// Deno deploy target. Minimal Google OAuth for Calendar.

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.1";

const GOOGLE_CLIENT_ID = Deno.env.get("GOOGLE_CLIENT_ID")!;
const GOOGLE_CLIENT_SECRET = Deno.env.get("GOOGLE_CLIENT_SECRET")!;
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;

// Scopes: adjust if you want readonly
const SCOPES = [
  "https://www.googleapis.com/auth/calendar.events",
  "https://www.googleapis.com/auth/calendar.readonly",
].join(" ");

const PROD_REDIRECT = "https://target-acquired.app/oauth/callback";
const DEV_REDIRECT = "http://localhost:3000/oauth/callback";
const ALLOWED_REDIRECTS = new Set([PROD_REDIRECT, DEV_REDIRECT]);

type TokenResp = {
  access_token: string;
  expires_in: number;
  refresh_token?: string;
  scope: string;
  token_type: string;
};

function json(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
}

async function getSupabaseClient(req: Request) {
  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    auth: { persistSession: false },
  });
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) throw new Response("Unauthorized", { status: 401 });
  return { supabase, user };
}

function buildAuthUrl(redirectUri: string, state: string) {
  const p = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID,
    redirect_uri: redirectUri,
    response_type: "code",
    access_type: "offline",
    prompt: "consent",
    scope: SCOPES,
    include_granted_scopes: "true",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${p.toString()}`;
}

async function exchangeCodeForTokens(code: string, redirectUri: string): Promise<TokenResp> {
  const body = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID,
    client_secret: GOOGLE_CLIENT_SECRET,
    code,
    grant_type: "authorization_code",
    redirect_uri: redirectUri,
  });
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!r.ok) throw new Error(`Token exchange failed: ${r.status} ${await r.text()}`);
  return (await r.json()) as TokenResp;
}

async function refreshIfNeeded(
  supabase: ReturnType<typeof createClient>,
  userId: string,
) {
  // Use the secure decryption function to get tokens
  const { data: tokenData, error: tokenError } = await supabase.rpc('get_decrypted_google_tokens', {
    p_user_id: userId
  });

  if (tokenError || !tokenData || tokenData.length === 0) {
    throw new Error("No tokens stored");
  }

  const row = tokenData[0];
  const now = Date.now();
  const expiry = new Date(row.expiry_ts).getTime();
  if (now < expiry - 60_000) return row.access_token; // still valid (1 min buffer)

  // refresh
  const body = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID,
    client_secret: GOOGLE_CLIENT_SECRET,
    grant_type: "refresh_token",
    refresh_token: row.refresh_token,
  });
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!r.ok) throw new Error(`Refresh failed: ${r.status} ${await r.text()}`);
  const t = (await r.json()) as TokenResp;

  const expiryTs = new Date(Date.now() + t.expires_in * 1000).toISOString();

  // Use the secure encrypted token storage function
  const { error: storeError } = await supabase.rpc('store_encrypted_google_token', {
    p_user_id: userId,
    p_access_token: t.access_token,
    p_refresh_token: row.refresh_token, // Google may omit refresh_token on refresh
    p_token_type: t.token_type ?? row.token_type,
    p_scope: t.scope ?? row.scope,
    p_expiry_ts: expiryTs
  });
  
  if (storeError) {
    throw new Error(`Failed to store encrypted tokens: ${storeError.message}`);
  }

  return t.access_token;
}

Deno.serve(async (req) => {
  try {
    const url = new URL(req.url);
    const pathname = url.pathname;

    // 1) GET /google-oauth/auth-url?redirect=<uri>
    if (pathname.endsWith("/auth-url")) {
      const { supabase, user } = await getSupabaseClient(req);
      const redirect = url.searchParams.get("redirect") ?? PROD_REDIRECT;
      if (!ALLOWED_REDIRECTS.has(redirect)) {
        return json({ error: "Invalid redirect" }, 400);
      }
      // Encode a CSRF-ish state with user id + return path if desired
      const state = btoa(JSON.stringify({ uid: user.id, r: redirect }));
      return json({ url: buildAuthUrl(redirect, state) });
    }

    // 2) GET /google-oauth/callback?code=...&state=...  (front-end will call us server-side)
    if (pathname.endsWith("/callback")) {
      const { supabase, user } = await getSupabaseClient(req);
      const code = url.searchParams.get("code");
      const state = url.searchParams.get("state");
      const redirect = url.searchParams.get("redirect") ?? PROD_REDIRECT;

      if (!code) return json({ error: "Missing code" }, 400);
      if (!state) return json({ error: "Missing state" }, 400);
      if (!ALLOWED_REDIRECTS.has(redirect)) return json({ error: "Invalid redirect" }, 400);

      // (Optional) verify state.uid === user.id
      try {
        const parsed = JSON.parse(atob(state));
        if (parsed?.uid !== user.id) {
          return json({ error: "State mismatch" }, 400);
        }
      } catch {
        return json({ error: "Bad state" }, 400);
      }

      const tokens = await exchangeCodeForTokens(code, redirect);
      const expiryTs = new Date(Date.now() + tokens.expires_in * 1000).toISOString();

      // Use the secure encrypted token storage function
      const { error: storeError } = await supabase.rpc('store_encrypted_google_token', {
        p_user_id: user.id,
        p_access_token: tokens.access_token,
        p_refresh_token: tokens.refresh_token ?? "",
        p_token_type: tokens.token_type,
        p_scope: tokens.scope,
        p_expiry_ts: expiryTs
      });
      
      if (storeError) {
        throw new Error(`Failed to store encrypted tokens: ${storeError.message}`);
      }

      return json({ ok: true });
    }

    // 3) GET /google-oauth/events (smoke test)
    if (pathname.endsWith("/events")) {
      const { supabase, user } = await getSupabaseClient(req);
      const accessToken = await refreshIfNeeded(supabase, user.id);

      const r = await fetch("https://www.googleapis.com/calendar/v3/calendars/primary/events?maxResults=5&orderBy=startTime&singleEvents=true", {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const data = await r.json();
      return json({ ok: true, data });
    }

    // 4) POST /google-oauth/events  { summary, startISO, endISO }
    if (pathname.endsWith("/events") && req.method === "POST") {
      const { supabase, user } = await getSupabaseClient(req);
      const accessToken = await refreshIfNeeded(supabase, user.id);
      const body = await req.json();

      const r = await fetch("https://www.googleapis.com/calendar/v3/calendars/primary/events", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          summary: body.summary ?? "Target Acquired Task",
          start: { dateTime: body.startISO },
          end: { dateTime: body.endISO },
        }),
      });

      if (!r.ok) return json({ ok: false, error: await r.text() }, r.status);
      return json({ ok: true, event: await r.json() });
    }

    return json({ error: "Not found" }, 404);
  } catch (e) {
    console.error(e);
    return json({ error: String(e?.message ?? e) }, 500);
  }
});