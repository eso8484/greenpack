import { createClient as createSupabaseClient } from "@supabase/supabase-js";

/**
 * An anonymous, cookie-less client for public catalogue reads (packages,
 * visible categories).
 *
 * It reads exactly what Row Level Security lets the public read — no session,
 * no service role — so a mistake in a query can never widen what a visitor
 * sees. And because it never touches `cookies()`, it is safe in module-level
 * caches and in metadata routes such as the sitemap.
 */
export function createPublicClient() {
  return createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );
}

export const SUPABASE_CONFIGURED =
  !!process.env.NEXT_PUBLIC_SUPABASE_URL &&
  process.env.NEXT_PUBLIC_SUPABASE_URL !== "your_supabase_project_url";
