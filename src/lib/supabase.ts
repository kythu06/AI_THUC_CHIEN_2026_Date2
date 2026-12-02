import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let cachedClient: SupabaseClient | null = null;

function readEnvValue(key: "VITE_SUPABASE_URL" | "VITE_SUPABASE_ANON_KEY"): string {
  const viteVal = import.meta.env?.[key];
  if (typeof viteVal === "string" && viteVal.trim()) {
    return viteVal.trim();
  }
  const proc = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process;
  const nodeVal = proc?.env?.[key];
  if (typeof nodeVal === "string" && nodeVal.trim()) {
    return nodeVal.trim();
  }
  return "";
}

export function isSupabaseConfigured(): boolean {
  return Boolean(
    readEnvValue("VITE_SUPABASE_URL") && readEnvValue("VITE_SUPABASE_ANON_KEY"),
  );
}

export function getSupabaseEnv(): { url: string; anonKey: string } {
  const url = readEnvValue("VITE_SUPABASE_URL");
  const anonKey = readEnvValue("VITE_SUPABASE_ANON_KEY");

  if (!url || !anonKey) {
    throw new Error(
      "Thiếu cấu hình Supabase Cloud (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY). Vui lòng thiết lập .env.local hoặc Environment Variables.",
    );
  }
  return { url, anonKey };
}

export function getSupabaseClient(): SupabaseClient {
  if (cachedClient) {
    return cachedClient;
  }
  const { url, anonKey } = getSupabaseEnv();
  cachedClient = createClient(url, anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
    },
  });
  return cachedClient;
}
