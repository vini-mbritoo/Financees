import { z } from "zod";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getEnv, isLocalModeAllowed, isSupabaseConfigured } from "@/lib/env";
import {
  createSignedSessionToken,
  setLocalSessionCookie,
  verifyPassword,
} from "@/server/auth/session";
import { fail, handleRouteError, ok } from "@/server/http";
import { checkRateLimit, getClientIp } from "@/server/security/rate-limit";
import { getRepository } from "@/server/storage/repository";

const loginSchema = z.object({
  email: z.string().trim().email("E-mail inválido."),
  password: z.string().min(1, "Informe sua senha."),
});

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const rl = checkRateLimit(`login:${ip}`, 15, 60_000);
    if (!rl.allowed) {
      return fail("RATE_LIMITED", "Muitas tentativas de login. Aguarde 1 minuto.", 429, {
        "Retry-After": String(rl.retryAfterSeconds),
      });
    }

    const body = loginSchema.parse(await request.json());
    const email = body.email.toLowerCase();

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
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password: body.password,
      });
      if (error || !data.user) {
        return fail("INVALID_CREDENTIALS", "E-mail ou senha incorretos.", 401);
      }
      return ok({
        id: data.user.id,
        email: data.user.email,
        fullName: (data.user.user_metadata?.full_name as string | undefined) ?? email.split("@")[0],
        mode: "supabase",
      });
    }

    if (!isLocalModeAllowed()) {
      return fail("AUTH_UNAVAILABLE", "Autenticação externa não configurada.", 503);
    }

    const repo = getRepository();
    const user = await repo.getLocalUserByEmail(email);
    if (!user || !verifyPassword(body.password, user.passwordHash, user.passwordSalt)) {
      return fail("INVALID_CREDENTIALS", "E-mail ou senha incorretos.", 401);
    }

    const token = createSignedSessionToken({
      id: user.id,
      email: user.email,
      fullName: user.fullName,
    });
    await setLocalSessionCookie(token);

    return ok({
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      mode: "local",
    });
  } catch (err) {
    return handleRouteError(err, "POST /api/v1/auth/login");
  }
}
