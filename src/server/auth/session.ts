import crypto from "node:crypto";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { getEnv, getSessionSecret, isLocalModeAllowed, isSupabaseConfigured } from "@/lib/env";
import { AppError } from "@/server/http";
import { getRepository } from "@/server/storage/repository";

export const SESSION_COOKIE_NAME = "financees_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 dias

export interface SessionUser {
  id: string;
  email: string;
  fullName: string;
  authMode: "supabase" | "local";
}

export function hashPassword(password: string, salt?: string) {
  const usedSalt = salt ?? crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, usedSalt, 64).toString("hex");
  return { hash, salt: usedSalt };
}

export function verifyPassword(password: string, storedHash: string, storedSalt: string): boolean {
  const candidate = crypto.scryptSync(password, storedSalt, 64);
  const stored = Buffer.from(storedHash, "hex");
  if (candidate.length !== stored.length) return false;
  return crypto.timingSafeEqual(candidate, stored);
}

function signPayload(payloadB64: string): string {
  return crypto
    .createHmac("sha256", getSessionSecret())
    .update(payloadB64)
    .digest("base64url");
}

export function createSignedSessionToken(user: {
  id: string;
  email: string;
  fullName: string;
}): string {
  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
  const payloadB64 = Buffer.from(
    JSON.stringify({ sub: user.id, email: user.email, name: user.fullName, exp }),
  ).toString("base64url");
  const sig = signPayload(payloadB64);
  return `${payloadB64}.${sig}`;
}

export function verifySignedSessionToken(token: string | undefined): SessionUser | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, sig] = parts;
  const expected = signPayload(payloadB64);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8")) as {
      sub?: string;
      email?: string;
      name?: string;
      exp?: number;
    };
    if (!parsed.sub || !parsed.email || !parsed.exp) return null;
    if (Math.floor(Date.now() / 1000) > parsed.exp) return null;
    return {
      id: parsed.sub,
      email: parsed.email,
      fullName: parsed.name ?? parsed.email.split("@")[0],
      authMode: "local",
    };
  } catch {
    return null;
  }
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();

  if (isSupabaseConfigured()) {
    const env = getEnv();
    const supabase = createServerClient(
      env.NEXT_PUBLIC_SUPABASE_URL!,
      env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll: () => cookieStore.getAll(),
          setAll: (cookiesToSet) => {
            try {
              for (const { name, value, options } of cookiesToSet) {
                cookieStore.set(name, value, options);
              }
            } catch {
              // Ignorado em Server Components read-only
            }
          },
        },
      },
    );
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user?.email) return null;
    const repo = getRepository();
    const profile = await repo.getProfile(user.id);
    if (!profile) {
      await repo.upsertProfile({
        id: user.id,
        email: user.email,
        fullName:
          (user.user_metadata?.full_name as string | undefined) ??
          user.email.split("@")[0],
        currency: "BRL",
        privacyConsentAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    }
    return {
      id: user.id,
      email: user.email,
      fullName:
        profile?.fullName ??
        (user.user_metadata?.full_name as string | undefined) ??
        user.email.split("@")[0],
      authMode: "supabase",
    };
  }

  if (!isLocalModeAllowed()) return null;

  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const session = verifySignedSessionToken(rawToken);
  if (!session) return null;

  const repo = getRepository();
  const existing = await repo.getLocalUserById(session.id);
  if (!existing) return null;
  return {
    id: existing.id,
    email: existing.email,
    fullName: existing.fullName,
    authMode: "local",
  };
}

export async function requireSessionUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) {
    throw new AppError("UNAUTHORIZED", "Faça login para acessar seus dados financeiros.", 401);
  }
  return user;
}

export async function setLocalSessionCookie(token: string) {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function clearLocalSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}
