import crypto from "node:crypto";
import { z } from "zod";
import { getAppBaseUrl, getEnv, isLocalModeAllowed, isSupabaseConfigured } from "@/lib/env";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import {
  createSignedSessionToken,
  hashPassword,
  setLocalSessionCookie,
} from "@/server/auth/session";
import { fail, handleRouteError, ok } from "@/server/http";
import { checkRateLimit, getClientIp } from "@/server/security/rate-limit";
import { getRepository } from "@/server/storage/repository";

const registerSchema = z.object({
  fullName: z.string().trim().min(2, "Informe seu nome.").max(80),
  email: z.string().trim().email("E-mail inválido.").max(120),
  password: z.string().min(8, "A senha deve ter pelo menos 8 caracteres.").max(120),
  acceptPrivacy: z.boolean().refine((v) => v === true, "Confirme o aviso de privacidade."),
});

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const rl = checkRateLimit(`register:${ip}`, 10, 60_000);
    if (!rl.allowed) {
      return fail("RATE_LIMITED", "Muitas tentativas. Aguarde um instante.", 429, {
        "Retry-After": String(rl.retryAfterSeconds),
      });
    }

    const body = registerSchema.parse(await request.json());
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
      const emailRedirectTo = `${getAppBaseUrl(request)}/auth/callback`;
      const { data, error } = await supabase.auth.signUp({
        email,
        password: body.password,
        options: {
          data: { full_name: body.fullName },
          emailRedirectTo,
        },
      });
      if (error) {
        return fail("AUTH_ERROR", error.message, 400);
      }
      if (data.user) {
        const repo = getRepository();
        await repo.upsertProfile({
          id: data.user.id,
          email,
          fullName: body.fullName,
          currency: "BRL",
          privacyConsentAt: new Date().toISOString(),
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
      }
      return ok(
        {
          id: data.user?.id ?? null,
          email,
          fullName: body.fullName,
          mode: "supabase",
          needsEmailConfirmation: !data.session,
        },
        201,
      );
    }

    if (!isLocalModeAllowed()) {
      return fail("AUTH_UNAVAILABLE", "Autenticação externa não configurada.", 503);
    }

    const repo = getRepository();
    const existing = await repo.getLocalUserByEmail(email);
    if (existing) {
      return fail("EMAIL_EXISTS", "Já existe uma conta cadastrada com este e-mail.", 409);
    }

    const userId = crypto.randomUUID();
    const nowIso = new Date().toISOString();
    const { hash, salt } = hashPassword(body.password);
    await repo.createLocalUser({
      id: userId,
      email,
      fullName: body.fullName,
      passwordHash: hash,
      passwordSalt: salt,
      createdAt: nowIso,
    });
    await repo.upsertProfile({
      id: userId,
      email,
      fullName: body.fullName,
      currency: "BRL",
      privacyConsentAt: nowIso,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    const token = createSignedSessionToken({ id: userId, email, fullName: body.fullName });
    await setLocalSessionCookie(token);

    return ok({ id: userId, email, fullName: body.fullName, mode: "local" }, 201);
  } catch (err) {
    return handleRouteError(err, "POST /api/v1/auth/register");
  }
}
