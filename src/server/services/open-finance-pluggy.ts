import crypto from "node:crypto";
import { getEnv, isPluggyConfigured } from "@/lib/env";
import { normalizeMerchant, slugifyCategoryHint } from "@/lib/format";
import { AppError } from "@/server/http";
import type { FinanceRepository } from "@/server/storage/interface";
import type {
  AssetClass,
  CategoryRecord,
  TransactionRecord,
} from "@/server/storage/types";
import { recalculateCardInvoices } from "./credit-card-engine";
import { refreshUserInsights } from "./insights-engine";
import { recordDailyInvestmentSnapshot } from "./investments-service";

const PLUGGY_BASE_URL = "https://api.pluggy.ai";

export interface PluggyAccountPayload {
  id: string;
  name: string;
  type: string;
  subtype?: string;
  number?: string;
  balance?: number;
  currencyCode?: string;
  creditData?: {
    creditLimit?: number;
    balanceDueDate?: string;
    balanceCloseDate?: string;
    brand?: string;
  };
}

export interface PluggyTransactionPayload {
  id: string;
  description: string;
  amount: number;
  date: string;
  type?: string;
  status?: string;
  category?: string;
}

export interface PluggyInvestmentPayload {
  id: string;
  name: string;
  type?: string;
  subtype?: string;
  code?: string;
  quantity?: number;
  balance?: number;
  amountOriginal?: number;
  amount?: number;
  dueDate?: string;
  institution?: { name?: string };
}

export function mapPluggyAssetClass(rawType?: string): AssetClass {
  const t = (rawType ?? "").toUpperCase();
  if (t === "FIXED_INCOME" || t === "SECURITY") return "fixed_income";
  if (t === "MUTUAL_FUND" || t === "FUND") return "fund";
  if (t === "EQUITY" || t === "STOCK") return "stock";
  if (t === "REAL_ESTATE_FUND" || t === "FII") return "fii";
  if (t === "ETF") return "etf";
  if (t === "CRYPTO") return "crypto";
  if (t === "PENSION") return "pension";
  return "other";
}

export function normalizePluggyTransaction(
  tx: PluggyTransactionPayload,
  ctx: {
    userId: string;
    accountId: string | null;
    creditCardId: string | null;
    categories: CategoryRecord[];
  },
): TransactionRecord | null {
  const rawAmt = Number(tx.amount ?? 0);
  if (!Number.isFinite(rawAmt) || rawAmt === 0) return null;

  const isCard = Boolean(ctx.creditCardId);
  const type: "income" | "expense" = isCard
    ? rawAmt < 0
      ? "income"
      : "expense"
    : tx.type?.toUpperCase() === "CREDIT" || rawAmt > 0
      ? "income"
      : "expense";

  const amountCents = Math.round(Math.abs(rawAmt) * 100);
  if (amountCents <= 0) return null;

  const occurredAt = String(tx.date ?? "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(occurredAt)) return null;

  const description = (tx.description || "Lançamento Open Finance").slice(0, 140);
  const hint = slugifyCategoryHint(description) ?? tx.category ?? null;
  const matchedCat = hint
    ? ctx.categories.find(
        (c) =>
          c.name.toLowerCase() === hint.toLowerCase() &&
          (type === "income" ? c.kind === "income" : c.kind === "expense"),
      )
    : undefined;

  return {
    id: crypto.randomUUID(),
    userId: ctx.userId,
    accountId: isCard ? null : ctx.accountId,
    creditCardId: isCard ? ctx.creditCardId : null,
    invoiceId: null,
    categoryId: matchedCat?.id ?? null,
    type,
    amountCents,
    description,
    merchantNormalized: normalizeMerchant(description),
    occurredAt,
    competenceDate: occurredAt,
    installmentGroupId: null,
    installmentNumber: null,
    installmentTotal: null,
    transferGroupId: null,
    status: tx.status?.toUpperCase() === "PENDING" ? "pending" : "posted",
    source: "pluggy",
    externalId: `pluggy:${tx.id}`,
    importBatchId: null,
    notes: "Sincronizado via Open Finance",
    createdAt: new Date().toISOString(),
  };
}

async function getPluggyApiKey(): Promise<string> {
  const env = getEnv();
  if (!isPluggyConfigured()) {
    throw new AppError(
      "PLUGGY_NOT_CONFIGURED",
      "Open Finance (Pluggy) ainda não está configurado. Adicione PLUGGY_CLIENT_ID e PLUGGY_CLIENT_SECRET nas variáveis de ambiente.",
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

export async function createPluggyConnectToken(
  userId: string,
  webhookUrl?: string,
): Promise<{ accessToken: string }> {
  const apiKey = await getPluggyApiKey();
  const options: Record<string, unknown> = {
    clientUserId: userId,
  };
  if (webhookUrl && webhookUrl.startsWith("https://")) {
    options.webhookUrl = webhookUrl;
  }

  const res = await fetch(`${PLUGGY_BASE_URL}/connect_token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-API-KEY": apiKey,
    },
    body: JSON.stringify({ options }),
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
): Promise<{
  accountsSynced: number;
  cardsSynced: number;
  transactionsSynced: number;
  investmentsSynced: number;
}> {
  const apiKey = await getPluggyApiKey();
  const headers = { "X-API-KEY": apiKey };

  let institutionName = "Instituição Open Finance";
  let consentExpiresAt: string | null = null;
  try {
    const itemRes = await fetch(
      `${PLUGGY_BASE_URL}/items/${encodeURIComponent(itemId)}`,
      { headers, signal: AbortSignal.timeout(10_000) },
    );
    if (itemRes.ok) {
      const itemData = (await itemRes.json()) as {
        connector?: { name?: string };
        consentExpiresAt?: string | null;
      };
      if (itemData.connector?.name) institutionName = itemData.connector.name;
      if (itemData.consentExpiresAt) consentExpiresAt = itemData.consentExpiresAt;
    }
  } catch {
  }

  const accountsRes = await fetch(
    `${PLUGGY_BASE_URL}/accounts?itemId=${encodeURIComponent(itemId)}`,
    { headers, signal: AbortSignal.timeout(12_000) },
  );
  if (!accountsRes.ok) {
    throw new AppError(
      "PLUGGY_SYNC_FAILED",
      "Não foi possível sincronizar contas do item Pluggy.",
      502,
    );
  }

  const accountsPayload = (await accountsRes.json()) as {
    results?: PluggyAccountPayload[];
  };
  const remoteAccounts = accountsPayload.results ?? [];

  const [connections, existingAccounts, existingCards, existingInvestments, categories] =
    await Promise.all([
      repo.listConnections(userId),
      repo.listAccounts(userId),
      repo.listCreditCards(userId),
      repo.listInvestments(userId),
      repo.listCategories(userId),
    ]);

  const nowIso = new Date().toISOString();
  let conn = connections.find(
    (c) => c.provider === "pluggy" && c.externalItemId === itemId,
  );
  conn = await repo.saveConnection(userId, {
    id: conn?.id ?? crypto.randomUUID(),
    userId,
    provider: "pluggy",
    institutionName,
    externalItemId: itemId,
    status: "active",
    consentExpiresAt: consentExpiresAt ?? conn?.consentExpiresAt ?? null,
    lastSyncedAt: nowIso,
    createdAt: conn?.createdAt ?? nowIso,
  });

  let accountsSynced = 0;
  let cardsSynced = 0;
  let transactionsSynced = 0;
  const syncedCardIds: string[] = [];

  for (const ra of remoteAccounts) {
    const isCredit = ra.type?.toUpperCase() === "CREDIT";
    let localAccountId: string | null = null;
    let localCardId: string | null = null;

    if (isCredit) {
      const existing = existingCards.find((c) => c.externalCardId === ra.id);
      const rawLast4 = (ra.number ?? "").replace(/\D/g, "").slice(-4);
      const dueDay = ra.creditData?.balanceDueDate
        ? Number(ra.creditData.balanceDueDate.slice(8, 10)) || 10
        : existing?.dueDay ?? 10;
      const closingDay = ra.creditData?.balanceCloseDate
        ? Number(ra.creditData.balanceCloseDate.slice(8, 10)) || 3
        : existing?.closingDay ?? Math.max(1, dueDay - 7);
      const card = await repo.saveCreditCard(userId, {
        id: existing?.id ?? crypto.randomUUID(),
        userId,
        connectionId: conn.id,
        name: ra.name || `Cartão ${institutionName}`,
        institution: institutionName,
        brand: ra.creditData?.brand || existing?.brand || "Mastercard",
        last4: rawLast4.length === 4 ? rawLast4 : existing?.last4 ?? "0000",
        limitCents: Math.round((ra.creditData?.creditLimit ?? 0) * 100),
        closingDay: Math.max(1, Math.min(31, closingDay)),
        dueDay: Math.max(1, Math.min(31, dueDay)),
        color: existing?.color ?? "#D4B475",
        defaultAccountId: existing?.defaultAccountId ?? null,
        externalCardId: ra.id,
        archivedAt: null,
        createdAt: existing?.createdAt ?? nowIso,
      });
      localCardId = card.id;
      syncedCardIds.push(card.id);
      cardsSynced += 1;
    } else {
      const existing = existingAccounts.find((a) => a.externalAccountId === ra.id);
      const acc = await repo.saveAccount(userId, {
        id: existing?.id ?? crypto.randomUUID(),
        userId,
        connectionId: conn.id,
        name: ra.name || institutionName,
        institution: institutionName,
        type: ra.subtype?.toUpperCase() === "SAVINGS_ACCOUNT" ? "savings" : "checking",
        balanceCents: Math.round((ra.balance ?? 0) * 100),
        currency: ra.currencyCode ?? "BRL",
        includeInNetWorth: existing?.includeInNetWorth ?? true,
        color: existing?.color ?? "#34D399",
        externalAccountId: ra.id,
        archivedAt: null,
        createdAt: existing?.createdAt ?? nowIso,
      });
      localAccountId = acc.id;
      accountsSynced += 1;
    }

    try {
      const txRes = await fetch(
        `${PLUGGY_BASE_URL}/transactions?accountId=${encodeURIComponent(ra.id)}&pageSize=200`,
        { headers, signal: AbortSignal.timeout(15_000) },
      );
      if (txRes.ok) {
        const txPayload = (await txRes.json()) as {
          results?: PluggyTransactionPayload[];
        };
        const mapped = (txPayload.results ?? [])
          .map((t) =>
            normalizePluggyTransaction(t, {
              userId,
              accountId: localAccountId,
              creditCardId: localCardId,
              categories,
            }),
          )
          .filter((t): t is TransactionRecord => t !== null);
        if (mapped.length > 0) {
          const bulk = await repo.saveTransactionsBulk(userId, mapped);
          transactionsSynced += bulk.inserted;
        }
      }
    } catch {
    }
  }

  for (const cardId of syncedCardIds) {
    await recalculateCardInvoices(repo, userId, cardId);
  }

  let investmentsSynced = 0;
  try {
    const invRes = await fetch(
      `${PLUGGY_BASE_URL}/investments?itemId=${encodeURIComponent(itemId)}`,
      { headers, signal: AbortSignal.timeout(12_000) },
    );
    if (invRes.ok) {
      const invPayload = (await invRes.json()) as {
        results?: PluggyInvestmentPayload[];
      };
      for (const ri of invPayload.results ?? []) {
        const existing = existingInvestments.find(
          (i) => i.externalInvestmentId === ri.id,
        );
        const currentValue = Number(ri.balance ?? ri.amount ?? 0);
        const investedValue = Number(ri.amountOriginal ?? ri.amount ?? currentValue);
        await repo.saveInvestment(userId, {
          id: existing?.id ?? crypto.randomUUID(),
          userId,
          accountId: existing?.accountId ?? null,
          connectionId: conn.id,
          assetClass: mapPluggyAssetClass(ri.type),
          name: ri.name || "Ativo Open Finance",
          ticker: ri.code ?? existing?.ticker ?? null,
          institution: ri.institution?.name || institutionName,
          quantity: String(ri.quantity ?? 1),
          investedCents: Math.max(0, Math.round(investedValue * 100)),
          currentValueCents: Math.max(0, Math.round(currentValue * 100)),
          liquidityDays: existing?.liquidityDays ?? 0,
          maturityDate: ri.dueDate ? ri.dueDate.slice(0, 10) : existing?.maturityDate ?? null,
          indexer: existing?.indexer ?? null,
          externalInvestmentId: ri.id,
          updatedAt: nowIso,
          createdAt: existing?.createdAt ?? nowIso,
        });
        investmentsSynced += 1;
      }
      if (investmentsSynced > 0) {
        await recordDailyInvestmentSnapshot(repo, userId);
      }
    }
  } catch {
  }

  await refreshUserInsights(repo, userId);

  return {
    accountsSynced,
    cardsSynced,
    transactionsSynced,
    investmentsSynced,
  };
}

function safeEqualHexOrText(aRaw: string, bRaw: string): boolean {
  const a = Buffer.from(aRaw);
  const b = Buffer.from(bRaw);
  if (a.length !== b.length || a.length === 0) return false;
  return crypto.timingSafeEqual(a, b);
}

export function verifyPluggyWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  customSecretHeader?: string | null,
): boolean {
  const secret = getEnv().PLUGGY_WEBHOOK_SECRET?.trim();
  if (!secret) return false;

  if (customSecretHeader) {
    const cleaned = customSecretHeader.replace(/^Bearer\s+/i, "").trim();
    if (safeEqualHexOrText(cleaned, secret)) {
      return true;
    }
  }

  if (!signatureHeader) return false;

  const trimmed = signatureHeader.trim();
  if (trimmed.includes("t=") && trimmed.includes("v1=")) {
    const parts = Object.fromEntries(
      trimmed.split(",").map((part) => {
        const idx = part.indexOf("=");
        return idx > 0
          ? [part.slice(0, idx).trim(), part.slice(idx + 1).trim()]
          : ["", ""];
      }),
    );
    const ts = Number(parts.t);
    const v1 = parts.v1;
    if (!Number.isFinite(ts) || !v1) return false;
    const nowSec = Math.floor(Date.now() / 1000);
    if (Math.abs(nowSec - ts) > 300) return false;

    const rawDigest = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
    const tsDigest = crypto
      .createHmac("sha256", secret)
      .update(`${parts.t}.${rawBody}`)
      .digest("hex");
    return safeEqualHexOrText(v1, rawDigest) || safeEqualHexOrText(v1, tsDigest);
  }

  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  return safeEqualHexOrText(trimmed.replace(/^sha256=/, "").trim(), expected);
}
