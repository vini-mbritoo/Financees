import crypto from "node:crypto";
import { detectBankBrand } from "@/lib/bank-brands";
import { addMonthsToKey, currentMonthKey, todayISO } from "@/lib/dates";
import { getEnv, isPluggyConfigured } from "@/lib/env";
import { normalizeMerchant, slugifyCategoryHint } from "@/lib/format";
import { AppError } from "@/server/http";
import { logger } from "@/server/security/logger";
import type { FinanceRepository } from "@/server/storage/interface";
import type {
  AssetClass,
  CardInvoiceRecord,
  CategoryRecord,
  TransactionRecord,
} from "@/server/storage/types";
import {
  computeInvoiceStatus,
  recalculateCardInvoices,
  resolveInvoiceDates,
  resolveInvoiceReferenceMonth,
} from "./credit-card-engine";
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

export interface PluggyCreditCardMetadata {
  cardNumber?: string | null;
  billForecastDate?: string | null;
  billPostDate?: string | null;
  purchaseDate?: string | null;
  totalInstallments?: number | null;
  installmentNumber?: number | null;
  paymentType?: string | null;
}

export interface PluggyTransactionPayload {
  id: string;
  description: string;
  amount: number;
  date: string;
  type?: string;
  status?: string;
  category?: string;
  creditCardMetadata?: PluggyCreditCardMetadata | null;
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

function deterministicUuid(seed: string): string {
  const hex = crypto.createHash("sha256").update(seed).digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

function isGenericInstitutionName(name: string | undefined | null): boolean {
  if (!name) return true;
  const trimmed = name.trim();
  return (
    trimmed.length === 0 ||
    trimmed === "MeuPluggy" ||
    trimmed === "Instituição Open Finance"
  );
}

function resolveNextPluggyTransactionsUrl(next: string | null | undefined): string | null {
  if (!next || typeof next !== "string") return null;
  const trimmed = next.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("https://") || trimmed.startsWith("http://")) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.origin !== PLUGGY_BASE_URL) return null;
      return parsed.toString();
    } catch {
      return null;
    }
  }
  if (trimmed.startsWith("/")) {
    return `${PLUGGY_BASE_URL}${trimmed}`;
  }
  if (trimmed.startsWith("?")) {
    return `${PLUGGY_BASE_URL}/v2/transactions${trimmed}`;
  }
  return null;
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
    closingDay?: number;
  },
): TransactionRecord | null {
  const rawAmt = Number(tx.amount ?? 0);
  if (!Number.isFinite(rawAmt) || rawAmt === 0) return null;

  const isCard = Boolean(ctx.creditCardId);
  const description = (tx.description || "Lançamento Open Finance").slice(0, 140);
  const isCardCredit = isCard && (tx.type?.toUpperCase() === "CREDIT" || rawAmt < 0);
  const isInvoicePayment =
    isCardCredit &&
    /pagamento recebido|pagto fatura|pagamento de fatura/i.test(description);

  const type: TransactionRecord["type"] = isCard
    ? isInvoicePayment
      ? "invoice_payment"
      : isCardCredit
        ? "income"
        : "expense"
    : tx.type?.toUpperCase() === "CREDIT" || rawAmt > 0
      ? "income"
      : "expense";

  const amountCents = Math.round(Math.abs(rawAmt) * 100);
  if (amountCents <= 0) return null;

  const occurredAt = String(tx.date ?? "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(occurredAt)) return null;

  const meta = tx.creditCardMetadata ?? null;
  const forecastMonth = meta?.billForecastDate?.slice(0, 7) ?? "";
  const competenceDate = isCard
    ? /^\d{4}-\d{2}$/.test(forecastMonth)
      ? `${forecastMonth}-01`
      : `${resolveInvoiceReferenceMonth(occurredAt, ctx.closingDay ?? 3)}-01`
    : occurredAt;

  const rawTotalInstallments = Number(meta?.totalInstallments ?? 0);
  const hasInstallments =
    isCard && Number.isFinite(rawTotalInstallments) && rawTotalInstallments > 1;
  const installmentTotal = hasInstallments ? Math.round(rawTotalInstallments) : null;
  const rawInstallmentNumber = Number(meta?.installmentNumber ?? 0);
  const installmentNumber =
    hasInstallments && Number.isFinite(rawInstallmentNumber) && rawInstallmentNumber > 0
      ? Math.round(rawInstallmentNumber)
      : null;

  const merchantNormalized = normalizeMerchant(description);
  const merchantBase = normalizeMerchant(
    description
      .replace(/\(\s*\d+\s*\/\s*\d+\s*\)/g, " ")
      .replace(/\b\d+\s*\/\s*\d+\b/g, " "),
  );
  const purchaseAnchor = (meta?.purchaseDate ?? occurredAt).slice(0, 10);
  const installmentGroupId =
    hasInstallments && installmentTotal
      ? deterministicUuid(
          `${ctx.creditCardId}|${merchantBase}|${purchaseAnchor}|${installmentTotal}`,
        )
      : null;

  const hint = slugifyCategoryHint(description) ?? tx.category ?? null;
  const matchedCat =
    hint && type !== "invoice_payment"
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
    merchantNormalized,
    occurredAt,
    competenceDate,
    installmentGroupId,
    installmentNumber,
    installmentTotal,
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

export interface PluggyCardBalanceInfo {
  reportedBalanceCents: number;
  openMonth: string;
  closingDay: number;
  dueDay: number;
}

export async function reconcilePluggyCardInvoices(
  repo: FinanceRepository,
  userId: string,
  cardId: string,
  info: PluggyCardBalanceInfo,
  refToday = todayISO(),
): Promise<CardInvoiceRecord[]> {
  const updatedInvoices = await recalculateCardInvoices(repo, userId, cardId);
  const nowIso = new Date().toISOString();
  const past = updatedInvoices.filter((inv) => inv.referenceMonth < info.openMonth);
  const current = updatedInvoices.find((inv) => inv.referenceMonth === info.openMonth);
  const future = updatedInvoices.filter((inv) => inv.referenceMonth > info.openMonth);

  const toSave: CardInvoiceRecord[] = [];
  for (const inv of past) {
    if (inv.dueDate < refToday && inv.paidCents < inv.totalCents) {
      toSave.push({
        ...inv,
        paidCents: inv.totalCents,
        status: "paid",
      });
    }
  }

  if (info.reportedBalanceCents > 0) {
    const futureOpenCents = future.reduce(
      (sum, inv) => sum + Math.max(0, inv.totalCents - inv.paidCents),
      0,
    );
    const targetCurrentRemaining = Math.max(0, info.reportedBalanceCents - futureOpenCents);
    const { closingDate, dueDate } = resolveInvoiceDates(
      info.openMonth,
      info.closingDay,
      info.dueDay,
    );
    const totalCents =
      current && current.totalCents >= targetCurrentRemaining
        ? current.totalCents
        : targetCurrentRemaining;
    const paidCents =
      current && current.totalCents >= targetCurrentRemaining
        ? current.totalCents - targetCurrentRemaining
        : 0;
    toSave.push({
      id: current?.id ?? crypto.randomUUID(),
      userId,
      creditCardId: cardId,
      referenceMonth: info.openMonth,
      closingDate,
      dueDate,
      totalCents,
      paidCents,
      status: computeInvoiceStatus({ closingDate, dueDate, totalCents, paidCents }, refToday),
      createdAt: current?.createdAt ?? nowIso,
    });
  }

  if (toSave.length > 0) {
    await Promise.all(toSave.map((inv) => repo.saveInvoice(userId, inv)));
  }

  return repo.listInvoices(userId, cardId);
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

  let remoteInstitutionName = "Instituição Open Finance";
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
      if (itemData.connector?.name) remoteInstitutionName = itemData.connector.name;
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
  const resolvedInstitutionName = !isGenericInstitutionName(conn?.institutionName)
    ? conn!.institutionName
    : remoteInstitutionName;

  conn = await repo.saveConnection(userId, {
    id: conn?.id ?? crypto.randomUUID(),
    userId,
    provider: "pluggy",
    institutionName: resolvedInstitutionName,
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
  const cardBalanceInfo = new Map<string, PluggyCardBalanceInfo>();
  const today = todayISO();

  for (const ra of remoteAccounts) {
    const isCredit = ra.type?.toUpperCase() === "CREDIT";
    let localAccountId: string | null = null;
    let localCardId: string | null = null;
    let activeClosingDay: number | undefined;

    if (isCredit) {
      const existing = existingCards.find((c) => c.externalCardId === ra.id);
      const rawLast4 = (ra.number ?? "").replace(/\D/g, "").slice(-4);
      const dueDay = Math.max(
        1,
        Math.min(
          31,
          ra.creditData?.balanceDueDate
            ? Number(ra.creditData.balanceDueDate.slice(8, 10)) || 10
            : existing?.dueDay ?? 10,
        ),
      );
      const closingDay = Math.max(
        1,
        Math.min(
          31,
          ra.creditData?.balanceCloseDate
            ? Number(ra.creditData.balanceCloseDate.slice(8, 10)) || 3
            : existing?.closingDay ?? Math.max(1, dueDay - 7),
        ),
      );
      const institution = !isGenericInstitutionName(existing?.institution)
        ? existing!.institution
        : resolvedInstitutionName;
      const brand = detectBankBrand(
        resolvedInstitutionName,
        ra.name,
        existing?.institution,
        existing?.name,
      );
      const cardColor =
        brand.isKnown &&
        (!existing || existing.color === "#D4B475" || existing.color === "#34D399")
          ? brand.accentColor
          : existing?.color ?? (brand.isKnown ? brand.accentColor : "#D4B475");

      const card = await repo.saveCreditCard(userId, {
        id: existing?.id ?? crypto.randomUUID(),
        userId,
        connectionId: conn.id,
        name: existing?.name || ra.name || `Cartão ${institution}`,
        institution,
        brand: ra.creditData?.brand || existing?.brand || "Mastercard",
        last4: rawLast4.length === 4 ? rawLast4 : existing?.last4 ?? "0000",
        limitCents: Math.round((ra.creditData?.creditLimit ?? 0) * 100),
        closingDay,
        dueDay,
        color: cardColor,
        defaultAccountId: existing?.defaultAccountId ?? null,
        externalCardId: ra.id,
        archivedAt: null,
        createdAt: existing?.createdAt ?? nowIso,
      });
      localCardId = card.id;
      activeClosingDay = closingDay;
      syncedCardIds.push(card.id);
      const dueIsoRaw = ra.creditData?.balanceDueDate;
      const openMonth =
        dueIsoRaw && /^\d{4}-\d{2}-\d{2}/.test(dueIsoRaw)
          ? dueIsoRaw.slice(0, 10) < today
            ? addMonthsToKey(dueIsoRaw.slice(0, 7), 1)
            : dueIsoRaw.slice(0, 7)
          : currentMonthKey();
      cardBalanceInfo.set(card.id, {
        reportedBalanceCents: Math.max(0, Math.round((ra.balance ?? 0) * 100)),
        openMonth,
        closingDay,
        dueDay,
      });
      cardsSynced += 1;
    } else {
      const existing = existingAccounts.find((a) => a.externalAccountId === ra.id);
      const institution = !isGenericInstitutionName(existing?.institution)
        ? existing!.institution
        : resolvedInstitutionName;
      const brand = detectBankBrand(
        resolvedInstitutionName,
        ra.name,
        existing?.institution,
        existing?.name,
      );
      const accColor =
        brand.isKnown &&
        (!existing || existing.color === "#D4B475" || existing.color === "#34D399")
          ? brand.accentColor
          : existing?.color ?? (brand.isKnown ? brand.accentColor : "#34D399");

      const acc = await repo.saveAccount(userId, {
        id: existing?.id ?? crypto.randomUUID(),
        userId,
        connectionId: conn.id,
        name: existing?.name || ra.name || institution,
        institution,
        type: ra.subtype?.toUpperCase() === "SAVINGS_ACCOUNT" ? "savings" : "checking",
        balanceCents: Math.round((ra.balance ?? 0) * 100),
        currency: ra.currencyCode ?? "BRL",
        includeInNetWorth: existing?.includeInNetWorth ?? true,
        color: accColor,
        externalAccountId: ra.id,
        archivedAt: null,
        createdAt: existing?.createdAt ?? nowIso,
      });
      localAccountId = acc.id;
      accountsSynced += 1;
    }

    try {
      let nextUrl: string | null = `${PLUGGY_BASE_URL}/v2/transactions?accountId=${encodeURIComponent(ra.id)}`;
      for (let page = 0; page < 5 && nextUrl; page += 1) {
        const txRes = await fetch(nextUrl, {
          headers,
          signal: AbortSignal.timeout(15_000),
        });
        if (!txRes.ok) break;
        const txPayload = (await txRes.json()) as {
          results?: PluggyTransactionPayload[];
          next?: string | null;
        };
        const mapped = (txPayload.results ?? [])
          .map((t) =>
            normalizePluggyTransaction(t, {
              userId,
              accountId: localAccountId,
              creditCardId: localCardId,
              categories,
              closingDay: activeClosingDay,
            }),
          )
          .filter((t): t is TransactionRecord => t !== null);
        if (mapped.length > 0) {
          const bulk = await repo.saveTransactionsBulk(userId, mapped);
          transactionsSynced += bulk.inserted;
        }
        nextUrl = resolveNextPluggyTransactionsUrl(txPayload.next);
      }
    } catch {
    }
  }

  for (const cardId of syncedCardIds) {
    const info = cardBalanceInfo.get(cardId);
    if (info) {
      await reconcilePluggyCardInvoices(repo, userId, cardId, info, today);
    } else {
      await recalculateCardInvoices(repo, userId, cardId);
    }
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
        const institution = !isGenericInstitutionName(existing?.institution)
          ? existing!.institution
          : ri.institution?.name || resolvedInstitutionName;
        await repo.saveInvestment(userId, {
          id: existing?.id ?? crypto.randomUUID(),
          userId,
          accountId: existing?.accountId ?? null,
          connectionId: conn.id,
          assetClass: mapPluggyAssetClass(ri.type),
          name: existing?.name || ri.name || "Ativo Open Finance",
          ticker: ri.code ?? existing?.ticker ?? null,
          institution,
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

export async function syncAllUserPluggyConnections(
  repo: FinanceRepository,
  userId: string,
  options?: { force?: boolean; minAgeMinutes?: number },
): Promise<{
  totalConnections: number;
  syncedCount: number;
  skippedCount: number;
  failedCount: number;
  lastSyncedAt: string | null;
}> {
  const force = options?.force ?? false;
  const minAgeMinutes = options?.minAgeMinutes ?? 5;
  const cutoffMs = Date.now() - minAgeMinutes * 60_000;

  const connections = (await repo.listConnections(userId)).filter(
    (c) => c.provider === "pluggy" && c.status === "active" && Boolean(c.externalItemId),
  );

  let syncedCount = 0;
  let skippedCount = 0;
  let failedCount = 0;
  let latestSyncedAt: string | null = null;

  for (const conn of connections) {
    if (conn.lastSyncedAt && (!latestSyncedAt || conn.lastSyncedAt > latestSyncedAt)) {
      latestSyncedAt = conn.lastSyncedAt;
    }
    const lastMs = conn.lastSyncedAt ? new Date(conn.lastSyncedAt).getTime() : 0;
    if (!force && lastMs > cutoffMs) {
      skippedCount += 1;
      continue;
    }
    try {
      await syncPluggyItem(repo, userId, conn.externalItemId!);
      syncedCount += 1;
      latestSyncedAt = new Date().toISOString();
    } catch (err) {
      failedCount += 1;
      logger.warn("pluggy_auto_sync_failed", {
        connectionId: conn.id,
        message: err instanceof Error ? err.message : "unknown",
      });
    }
  }

  return {
    totalConnections: connections.length,
    syncedCount,
    skippedCount,
    failedCount,
    lastSyncedAt: latestSyncedAt,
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
