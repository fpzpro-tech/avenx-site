/**
 * Même projet Supabase que l'app iOS / Android (comptes, XP et classements partagés).
 * La clé « anon » est publique par conception : la sécurité repose sur les règles RLS.
 * Les variables Vercel, si elles sont définies, prennent le dessus.
 */
export const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://lujukjrdmhyonptzbwuk.supabase.co";

export const SUPABASE_ANON_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imx1anVranJkbWh5b25wdHpid3VrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzY2MDU1NjEsImV4cCI6MjA5MjE4MTU2MX0.TZEJp5juczEWiOFbi3GgJz3zt7tnbKK78bgeoNTMij4";
