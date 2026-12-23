import crypto from "node:crypto";
import { getEnv, isPluggyConfigured } from "@/lib/env";
import { AppError } from "@/server/http";
import type { FinanceRepository } from "@/server/storage/interface";

const PLUGGY_BASE_URL = "https://api.pluggy.ai";

async function getPluggyApiKey(): Promise<string> {
  const env = getEnv();
  if (!isPluggyConfigured()) {
    throw new AppError(
      "PLUGGY_NOT_CONFIGURED",
      "Open Finance (Pluggy) ainda não está configurado. Adicione PLUGGY_CLIENT_ID e PLUGGY_CLIENT_SECRET no .env.local ou use a importação OFX/CSV gratuita.",
      503,
    );
  }

  const res = await fetch(`${PLUGGY_BASE_URL}/auth`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      clientId: env.PLUGGY_CLIENT_ID,
      clientSecret: env.PLUGGY_CLIENT_SECRET,
    }),
    signal: AbortSignal.timeout(10_000),
  });

  if (!res.ok) {
    throw new AppError(
      "PLUGGY_AUTH_FAILED",
      "Não foi possível autenticar na API do Open Finance (Pluggy).",
      502,
    );
  }

  const body = (await res.json()) as { apiKey?: string };
  if (!body.apiKey) {
    throw new AppError("PLUGGY_AUTH_FAILED", "Resposta inválida da API Pluggy.", 502);
  }
  return body.apiKey;
}

export async function createPluggyConnectToken(userId: string): Promise<{ accessToken: string }> {
  const apiKey = await getPluggyApiKey();
  const res = await fetch(`${PLUGGY_BASE_URL}/connect_token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-API-KEY": apiKey,
    },
    body: JSON.stringify({
      options: {
        clientUserId: userId,
      },
    }),
    signal: AbortSignal.timeout(10_000),
  });

  if (!res.ok) {
    throw new AppError(
      "PLUGGY_CONNECT_FAILED",
      "Falha ao gerar token de conexão Open Finance.",
      502,
    );
  }

  const body = (await res.json()) as { accessToken?: string };
  if (!body.accessToken) {
    throw new AppError("PLUGGY_CONNECT_FAILED", "Token de conexão ausente na resposta.", 502);
  }
  return { accessToken: body.accessToken };
}

export async function syncPluggyItem(
  repo: FinanceRepository,
  userId: string,
  itemId: string,
): Promise<{ accountsSynced: number; transactionsSynced: number; investmentsSynced: number }> {
  const apiKey = await getPluggyApiKey();

  const accountsRes = await fetch(
    `${PLUGGY_BASE_URL}/accounts?itemId=${encodeURIComponent(itemId)}`,
    {
      headers: { "X-API-KEY": apiKey },
      signal: AbortSignal.timeout(12_000),
    },
  );
  if (!accountsRes.ok) {
    throw new AppError("PLUGGY_SYNC_FAILED", "Não foi possível sincronizar contas do item Pluggy.", 502);
  }

  const accountsPayload = (await accountsRes.json()) as {
    results?: Array<{
      id: string;
      name: string;
      type: string;
      balance: number;
      currencyCode?: string;
    }>;
  };
  const remoteAccounts = accountsPayload.results ?? [];
  const connections = await repo.listConnections(userId);
  let conn = connections.find((c) => c.provider === "pluggy" && c.externalItemId === itemId);
  if (!conn) {
    conn = await repo.saveConnection(userId, {
      id: crypto.randomUUID(),
      userId,
      provider: "pluggy",
      institutionName: "Instituição Open Finance",
      externalItemId: itemId,
      status: "active",
      consentExpiresAt: null,
      lastSyncedAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
    });
  } else {
    await repo.saveConnection(userId, {
      ...conn,
      status: "active",
      lastSyncedAt: new Date().toISOString(),
    });
  }

  let accountsSynced = 0;
  for (const ra of remoteAccounts) {
    const existing = (await repo.listAccounts(userId)).find(
      (a) => a.externalAccountId === ra.id,
    );
    await repo.saveAccount(userId, {
      id: existing?.id ?? crypto.randomUUID(),
      userId,
      connectionId: conn.id,
      name: ra.name,
      institution: conn.institutionName,
      type: ra.type === "CREDIT" ? "checking" : ra.type === "SAVINGS" ? "savings" : "checking",
      balanceCents: Math.round((ra.balance ?? 0) * 100),
      currency: ra.currencyCode ?? "BRL",
      includeInNetWorth: existing?.includeInNetWorth ?? true,
      color: existing?.color ?? "#34D399",
      externalAccountId: ra.id,
      archivedAt: null,
      createdAt: existing?.createdAt ?? new Date().toISOString(),
    });
    accountsSynced += 1;
  }

  return { accountsSynced, transactionsSynced: 0, investmentsSynced: 0 };
}

export function verifyPluggyWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
): boolean {
  const secret = getEnv().PLUGGY_WEBHOOK_SECRET;
  if (!secret || !signatureHeader) return false;
  const expected = crypto
    .createHmac("sha256", secret)
    .update(rawBody)
    .digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(signatureHeader.replace(/^sha256=/, "").trim());
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
