/** Public configuration. Throws early with a clear message if misconfigured. */
export function publicEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    throw new Error("Supabase is not configured. Copy .env.example to .env.local and fill it in.");
  }
  return { url, anonKey, siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000" };
}
