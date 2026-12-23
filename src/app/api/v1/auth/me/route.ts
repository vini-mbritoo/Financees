import {
  isDatabaseConfigured,
  isGeminiConfigured,
  isLocalModeAllowed,
  isPluggyConfigured,
  isSupabaseConfigured,
} from "@/lib/env";
import { getSessionUser } from "@/server/auth/session";
import { ok } from "@/server/http";

export async function GET() {
  const user = await getSessionUser();
  return ok({
    user,
    integrations: {
      supabase: isSupabaseConfigured(),
      database: isDatabaseConfigured(),
      localMode: isLocalModeAllowed(),
      gemini: isGeminiConfigured(),
      pluggy: isPluggyConfigured(),
    },
  });
}
