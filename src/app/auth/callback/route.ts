import { createServerClient } from "@supabase/ssr";
import type { EmailOtpType } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getAppBaseUrl, getEnv, isSupabaseConfigured } from "@/lib/env";
import { getRepository } from "@/server/storage/repository";

function resolveSafeNextPath(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) {
    return "/dashboard";
  }
  return raw;
}

export async function GET(request: Request) {
  const baseUrl = getAppBaseUrl(request);
  if (!isSupabaseConfigured()) {
    return NextResponse.redirect(`${baseUrl}/login`);
  }

  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type");
  const safeNext = resolveSafeNextPath(url.searchParams.get("next"));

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

  let verified = false;
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    verified = !error;
  } else if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: type as EmailOtpType,
    });
    verified = !error;
  }

  if (!verified) {
    return NextResponse.redirect(`${baseUrl}/login?error=email_confirmation_failed`);
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user?.email) {
    const repo = getRepository();
    const existing = await repo.getProfile(user.id);
    if (!existing) {
      const nowIso = new Date().toISOString();
      await repo.upsertProfile({
        id: user.id,
        email: user.email,
        fullName:
          (user.user_metadata?.full_name as string | undefined) ??
          user.email.split("@")[0],
        currency: "BRL",
        privacyConsentAt: nowIso,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }
  }

  return NextResponse.redirect(`${baseUrl}${safeNext}`);
}
