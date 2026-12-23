import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  FINANCEES_ALLOW_LOCAL_MODE: z.string().optional(),
  FINANCEES_SESSION_SECRET: z.string().optional(),
  NEXT_PUBLIC_APP_URL: z.string().optional(),
  NEXT_PUBLIC_SUPABASE_URL: z.string().optional(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),
  DATABASE_URL: z.string().optional(),
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().default("gemini-2.5-flash"),
  PLUGGY_CLIENT_ID: z.string().optional(),
  PLUGGY_CLIENT_SECRET: z.string().optional(),
  PLUGGY_WEBHOOK_SECRET: z.string().optional(),
});

export type AppEnv = z.infer<typeof envSchema>;

let cachedEnv: AppEnv | null = null;

export function getEnv(): AppEnv {
  if (!cachedEnv) {
    cachedEnv = envSchema.parse(process.env);
  }
  return cachedEnv;
}

export function resetEnvCache() {
  cachedEnv = null;
}

export function isSupabaseConfigured(): boolean {
  const env = getEnv();
  return Boolean(
    env.NEXT_PUBLIC_SUPABASE_URL?.trim() && env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim(),
  );
}

export function isDatabaseConfigured(): boolean {
  const env = getEnv();
  return Boolean(env.DATABASE_URL?.trim());
}

export function isGeminiConfigured(): boolean {
  const env = getEnv();
  return Boolean(env.GEMINI_API_KEY?.trim());
}

export function isPluggyConfigured(): boolean {
  const env = getEnv();
  return Boolean(env.PLUGGY_CLIENT_ID?.trim() && env.PLUGGY_CLIENT_SECRET?.trim());
}

export function isLocalModeAllowed(): boolean {
  const env = getEnv();
  if (isSupabaseConfigured() && isDatabaseConfigured()) {
    return false;
  }
  if (env.NODE_ENV === "production") {
    return env.FINANCEES_ALLOW_LOCAL_MODE === "true";
  }
  return env.FINANCEES_ALLOW_LOCAL_MODE !== "false";
}

export function getSessionSecret(): string {
  const env = getEnv();
  if (env.FINANCEES_SESSION_SECRET && env.FINANCEES_SESSION_SECRET.length >= 16) {
    return env.FINANCEES_SESSION_SECRET;
  }
  if (env.NODE_ENV === "production") {
    throw new Error(
      "FINANCEES_SESSION_SECRET ausente ou curto em produção (mínimo 16 caracteres).",
    );
  }
  return "financees-dev-local-only-secret-change-in-production";
}

export function getAppBaseUrl(request?: Request): string {
  const configured = getEnv().NEXT_PUBLIC_APP_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, "");
  }
  const prodHost = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (prodHost) {
    return `https://${prodHost.replace(/^https?:\/\//, "").replace(/\/+$/, "")}`;
  }
  if (request) {
    const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
    const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
    if (forwardedHost) {
      return `${forwardedProto || "https"}://${forwardedHost}`;
    }
    return new URL(request.url).origin;
  }
  return "http://localhost:3000";
}
