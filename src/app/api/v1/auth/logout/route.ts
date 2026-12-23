import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getEnv, isSupabaseConfigured } from "@/lib/env";
import { clearLocalSessionCookie } from "@/server/auth/session";
import { ok } from "@/server/http";

export async function POST() {
  if (isSupabaseConfigured()) {
    const env = getEnv();
    const cookieStore = await cookies();
    const supabase = createServerClient(
      env.NEXT_PUBLIC_SUPABASE_URL!,
      env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll: () => cookieStore.getAll(),
          setAll: (list) => {
            for (const { name, value, options } of list) {
              cookieStore.set(name, value, options);
            }
          },
        },
      },
    );
    await supabase.auth.signOut();
  }
  await clearLocalSessionCookie();
  return ok({ loggedOut: true });
}
