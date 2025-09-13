import { supabase } from "@/integrations/supabase/client";

export async function getAuthUrl(redirect: string) {
  const { data: { session } } = await supabase.auth.getSession();
  const token = session?.access_token;
  
  const resp = await fetch(
    `https://feahugamyuccmcrdrzgq.supabase.co/functions/v1/google-oauth/auth-url?redirect=${encodeURIComponent(redirect)}`,
    { headers: { Authorization: `Bearer ${token ?? ""}` } }
  );
  const { url } = await resp.json();
  return url;
}

export async function completeCallback(params: URLSearchParams) {
  const { data: { session } } = await supabase.auth.getSession();
  const token = session?.access_token;
  
  const redirect = params.get("redirect") ?? window.location.origin + "/oauth/callback";
  const qs = new URLSearchParams({
    code: params.get("code") ?? "",
    state: params.get("state") ?? "",
    redirect: redirect,
  });
  const resp = await fetch(
    `https://feahugamyuccmcrdrzgq.supabase.co/functions/v1/google-oauth/callback?${qs.toString()}`,
    { headers: { Authorization: `Bearer ${token ?? ""}` } }
  );
  if (!resp.ok) throw new Error(await resp.text());
  return resp.json();
}