import crypto from "node:crypto";
import {
  addMonthsToKey,
  clampDayToMonth,
  currentMonthKey,
  daysBetweenISO,
  todayISO,
} from "@/lib/dates";
import { normalizeMerchant } from "@/lib/format";
import { percentOf, splitInstallments } from "@/lib/money";
import { AppError } from "@/server/http";
import type { FinanceRepository } from "@/server/storage/interface";
import type {
  CardInvoiceRecord,
  CreditCardRecord,
  InvoiceStatus,
  TransactionRecord,
} from "@/server/storage/types";

/**
 * Determina o mês de referência da fatura (YYYY-MM) para uma compra em `occurredAt`.
 * Se o dia da compra for maior ou igual ao dia de fechamento, cai na fatura do mês seguinte.
 */
export function resolveInvoiceReferenceMonth(
  occurredAt: string,
  closingDay: number,
  installmentIndexZeroBased = 0,
): string {
  const monthKey = occurredAt.slice(0, 7);
  const day = Number(occurredAt.slice(8, 10));
  const closingDate = clampDayToMonth(monthKey, closingDay);
  const effectiveClosingDay = Number(closingDate.slice(8, 10));
  const baseOffset = day >= effectiveClosingDay ? 1 : 0;
  return addMonthsToKey(monthKey, baseOffset + installmentIndexZeroBased);
}

export function resolveInvoiceDates(referenceMonth: string, closingDay: number, dueDay: number) {
  const closingDate = clampDayToMonth(referenceMonth, closingDay);
  // Se o dia de vencimento for menor que o fechamento, vence no mês seguinte
  const dueMonth = dueDay <= closingDay ? addMonthsToKey(referenceMonth, 1) : referenceMonth;
  const dueDate = clampDayToMonth(dueMonth, dueDay);
  return { closingDate, dueDate };
}

export function computeInvoiceStatus(
  inv: Pick<CardInvoiceRecord, "closingDate" | "dueDate" | "totalCents" | "paidCents">,
  refToday = todayISO(),
): InvoiceStatus {
  if (inv.totalCents <= 0) {
    return refToday > inv.closingDate ? "closed" : "open";
  }
  if (inv.paidCents >= inv.totalCents) return "paid";
  if (inv.paidCents > 0) {
    return refToday > inv.dueDate ? "overdue" : "partial";
  }
  if (refToday > inv.dueDate) return "overdue";
  if (refToday > inv.closingDate) return "closed";
  return "open";
}

export async function ensureInvoiceForMonth(
  repo: FinanceRepository,
  userId: string,
  card: CreditCardRecord,
  referenceMonth: string,
): Promise<CardInvoiceRecord> {
  const existing = (await repo.listInvoices(userId, card.id)).find(
    (i) => i.referenceMonth === referenceMonth,
  );
  if (existing) return existing;

  const { closingDate, dueDate } = resolveInvoiceDates(
    referenceMonth,
    card.closingDay,
    card.dueDay,
  );
  const invoice: CardInvoiceRecord = {
    id: crypto.randomUUID(),
    userId,
    creditCardId: card.id,
    referenceMonth,
    closingDate,
    dueDate,
    totalCents: 0,
    paidCents: 0,
    status: computeInvoiceStatus({ closingDate, dueDate, totalCents: 0, paidCents: 0 }),
    createdAt: new Date().toISOString(),
  };
  return repo.saveInvoice(userId, invoice);
}

/**
 * Recalcula o total e status de uma fatura a partir das transações vinculadas.
 */
export async function recalculateCardInvoices(
  repo: FinanceRepository,
  userId: string,
  cardId: string,
): Promise<CardInvoiceRecord[]> {
  const card = await repo.getCreditCard(userId, cardId);
  if (!card) return [];

  const [invoices, txs] = await Promise.all([
    repo.listInvoices(userId, cardId),
    repo.listTransactions(userId),
  ]);

  const cardTxs = txs.filter(
    (t) =>
      t.creditCardId === cardId &&
      t.status !== "canceled" &&
      t.type === "expense",
  );

  const byMonth = new Map<string, number>();
  for (const tx of cardTxs) {
    const m = tx.competenceDate.slice(0, 7);
    byMonth.set(m, (byMonth.get(m) ?? 0) + tx.amountCents);
  }

  const allMonths = new Set<string>([
    ...invoices.map((i) => i.referenceMonth),
    ...byMonth.keys(),
  ]);

  const today = todayISO();
  const updated: CardInvoiceRecord[] = [];
  for (const month of Array.from(allMonths).sort()) {
    const current = invoices.find((i) => i.referenceMonth === month);
    const { closingDate, dueDate } = resolveInvoiceDates(month, card.closingDay, card.dueDay);
    const totalCents = byMonth.get(month) ?? 0;
    const paidCents = current?.paidCents ?? 0;
    const next: CardInvoiceRecord = {
      id: current?.id ?? crypto.randomUUID(),
      userId,
      creditCardId: cardId,
      referenceMonth: month,
      closingDate,
      dueDate,
      totalCents,
      paidCents,
      status: computeInvoiceStatus({ closingDate, dueDate, totalCents, paidCents }, today),
      createdAt: current?.createdAt ?? new Date().toISOString(),
    };
    updated.push(await repo.saveInvoice(userId, next));
  }
  return updated;
}

export interface CardTimelineItem extends CardInvoiceRecord {
  remainingCents: number;
  isCurrent: boolean;
}

export interface CardSummaryDTO {
  card: CreditCardRecord;
  usedCents: number;
  availableCents: number;
  usagePct: number;
  overLimit: boolean;
  currentInvoice: CardTimelineItem | null;
  timeline: CardTimelineItem[];
  activeInstallments: Array<{
    groupId: string;
    description: string;
    installmentTotal: number;
    paidOrCurrentCount: number;
    nextAmountCents: number;
    remainingCents: number;
    firstDate: string;
  }>;
}

export function buildCardSummary(
  card: CreditCardRecord,
  invoices: CardInvoiceRecord[],
  transactions: TransactionRecord[],
  refMonth = currentMonthKey(),
  refToday = todayISO(),
): CardSummaryDTO {
  const cardInvoices = invoices.filter((i) => i.creditCardId === card.id);
  const invMap = new Map(cardInvoices.map((i) => [i.referenceMonth, i]));

  // Limite comprometido = saldo ainda não pago de todas as faturas (inclui parcelas futuras)
  const usedCents = cardInvoices.reduce(
    (sum, inv) => sum + Math.max(0, inv.totalCents - inv.paidCents),
    0,
  );
  const availableCents = card.limitCents - usedCents;
  const usagePct = percentOf(usedCents, card.limitCents);

  // Linha do tempo: mês anterior + atual + próximos 5 meses
  const timelineMonths = [-1, 0, 1, 2, 3, 4, 5].map((offset) =>
    addMonthsToKey(refMonth, offset),
  );
  const timeline = timelineMonths.map((month) => {
    const existing = invMap.get(month);
    const { closingDate, dueDate } = resolveInvoiceDates(month, card.closingDay, card.dueDay);
    const totalCents = existing?.totalCents ?? 0;
    const paidCents = existing?.paidCents ?? 0;
    const status = computeInvoiceStatus({ closingDate, dueDate, totalCents, paidCents }, refToday);
    const record: CardInvoiceRecord = existing
      ? { ...existing, status }
      : {
          id: `virtual-${card.id}-${month}`,
          userId: card.userId,
          creditCardId: card.id,
          referenceMonth: month,
          closingDate,
          dueDate,
          totalCents: 0,
          paidCents: 0,
          status,
          createdAt: "",
        };
    return {
      ...record,
      remainingCents: Math.max(0, totalCents - paidCents),
      isCurrent: month === refMonth,
    };
  });

  const currentInvoice = timeline.find((t) => t.isCurrent) ?? null;

  // Parcelamentos ativos
  const groups = new Map<string, TransactionRecord[]>();
  for (const tx of transactions) {
    if (
      tx.creditCardId === card.id &&
      tx.status !== "canceled" &&
      tx.installmentGroupId &&
      tx.installmentTotal &&
      tx.installmentTotal > 1
    ) {
      const list = groups.get(tx.installmentGroupId) ?? [];
      list.push(tx);
      groups.set(tx.installmentGroupId, list);
    }
  }

  const activeInstallments = Array.from(groups.entries())
    .map(([groupId, txs]) => {
      const sorted = [...txs].sort((a, b) => (a.installmentNumber ?? 0) - (b.installmentNumber ?? 0));
      const futureOrCurrent = sorted.filter((t) => t.competenceDate.slice(0, 7) >= refMonth);
      const remainingCents = futureOrCurrent.reduce((sum, t) => sum + t.amountCents, 0);
      const sample = sorted[0];
      return {
        groupId,
        description: sample.description.replace(/\s*\(\d+\/\d+\)$/, ""),
        installmentTotal: sample.installmentTotal ?? sorted.length,
        paidOrCurrentCount: Math.max(
          0,
          (sample.installmentTotal ?? sorted.length) - futureOrCurrent.length + (futureOrCurrent.some((t) => t.competenceDate.slice(0, 7) === refMonth) ? 1 : 0),
        ),
        nextAmountCents: futureOrCurrent[0]?.amountCents ?? sample.amountCents,
        remainingCents,
        firstDate: sample.occurredAt,
      };
    })
    .filter((item) => item.remainingCents > 0)
    .sort((a, b) => b.remainingCents - a.remainingCents);

  return {
    card,
    usedCents,
    availableCents,
    usagePct,
    overLimit: availableCents < 0,
    currentInvoice,
    timeline,
    activeInstallments,
  };
}

export async function createCardPurchase(
  repo: FinanceRepository,
  userId: string,
  input: {
    cardId: string;
    description: string;
    totalAmountCents: number;
    occurredAt: string;
    categoryId: string | null;
    installments: number;
    notes?: string | null;
  },
): Promise<{ transactions: TransactionRecord[]; overLimitWarning: boolean; availableAfterCents: number }> {
  const card = await repo.getCreditCard(userId, input.cardId);
  if (!card) {
    throw new AppError("CARD_NOT_FOUND", "Cartão não encontrado.", 404);
  }
  if (input.totalAmountCents <= 0) {
    throw new AppError("INVALID_AMOUNT", "O valor da compra deve ser maior que zero.", 400);
  }

  const installmentAmounts = splitInstallments(input.totalAmountCents, input.installments);
  const groupId = input.installments > 1 ? crypto.randomUUID() : null;
  const nowIso = new Date().toISOString();
  const created: TransactionRecord[] = [];

  for (let i = 0; i < installmentAmounts.length; i += 1) {
    const refMonth = resolveInvoiceReferenceMonth(input.occurredAt, card.closingDay, i);
    const inv = await ensureInvoiceForMonth(repo, userId, card, refMonth);
    const suffix = input.installments > 1 ? ` (${i + 1}/${input.installments})` : "";
    const tx: TransactionRecord = {
      id: crypto.randomUUID(),
      userId,
      accountId: null,
      creditCardId: card.id,
      invoiceId: inv.id,
      categoryId: input.categoryId,
      type: "expense",
      amountCents: installmentAmounts[i],
      description: `${input.description.trim()}${suffix}`,
      merchantNormalized: normalizeMerchant(input.description),
      occurredAt: input.occurredAt,
      competenceDate: `${refMonth}-01`,
      installmentGroupId: groupId,
      installmentNumber: input.installments > 1 ? i + 1 : null,
      installmentTotal: input.installments > 1 ? input.installments : null,
      transferGroupId: null,
      status: "posted",
      source: "manual",
      externalId: null,
      importBatchId: null,
      notes: input.notes ?? null,
      createdAt: nowIso,
    };
    created.push(await repo.saveTransaction(userId, tx));
  }

  const updatedInvoices = await recalculateCardInvoices(repo, userId, card.id);
  const used = updatedInvoices.reduce(
    (sum, inv) => sum + Math.max(0, inv.totalCents - inv.paidCents),
    0,
  );
  const availableAfterCents = card.limitCents - used;

  return {
    transactions: created,
    overLimitWarning: availableAfterCents < 0,
    availableAfterCents,
  };
}

export async function payCardInvoice(
  repo: FinanceRepository,
  userId: string,
  input: {
    cardId: string;
    invoiceId: string;
    accountId: string;
    amountCents: number;
    paidAt: string;
  },
): Promise<{ invoice: CardInvoiceRecord; remainingCents: number }> {
  const card = await repo.getCreditCard(userId, input.cardId);
  if (!card) throw new AppError("CARD_NOT_FOUND", "Cartão não encontrado.", 404);

  const invoice = await repo.getInvoice(userId, input.invoiceId);
  if (!invoice || invoice.creditCardId !== card.id) {
    throw new AppError("INVOICE_NOT_FOUND", "Fatura não encontrada.", 404);
  }

  const account = await repo.getAccount(userId, input.accountId);
  if (!account) throw new AppError("ACCOUNT_NOT_FOUND", "Conta para pagamento não encontrada.", 404);

  const openBalance = Math.max(0, invoice.totalCents - invoice.paidCents);
  if (input.amountCents <= 0) {
    throw new AppError("INVALID_AMOUNT", "O valor do pagamento deve ser maior que zero.", 400);
  }
  const paymentAmount = openBalance > 0 ? Math.min(input.amountCents, openBalance) : input.amountCents;

  // Debita a conta bancária
  await repo.saveAccount(userId, {
    ...account,
    balanceCents: account.balanceCents - paymentAmount,
  });

  // Registra lançamento de pagamento de fatura (não conta como nova despesa duplicada no fluxo)
  const paymentTx: TransactionRecord = {
    id: crypto.randomUUID(),
    userId,
    accountId: account.id,
    creditCardId: card.id,
    invoiceId: invoice.id,
    categoryId: "10000000-0000-4000-8000-000000000021",
    type: "invoice_payment",
    amountCents: paymentAmount,
    description: `Pagamento fatura ${card.name} (${invoice.referenceMonth})`,
    merchantNormalized: normalizeMerchant(`pagamento fatura ${card.name}`),
    occurredAt: input.paidAt,
    competenceDate: input.paidAt,
    installmentGroupId: null,
    installmentNumber: null,
    installmentTotal: null,
    transferGroupId: null,
    status: "posted",
    source: "manual",
    externalId: null,
    importBatchId: null,
    notes: null,
    createdAt: new Date().toISOString(),
  };
  await repo.saveTransaction(userId, paymentTx);

  const nextPaid = invoice.paidCents + paymentAmount;
  const updatedInvoice: CardInvoiceRecord = {
    ...invoice,
    paidCents: nextPaid,
    status: computeInvoiceStatus({
      closingDate: invoice.closingDate,
      dueDate: invoice.dueDate,
      totalCents: invoice.totalCents,
      paidCents: nextPaid,
    }),
  };
  await repo.saveInvoice(userId, updatedInvoice);

  return {
    invoice: updatedInvoice,
    remainingCents: Math.max(0, updatedInvoice.totalCents - updatedInvoice.paidCents),
  };
}

export function daysUntilInvoiceDue(invoice: CardInvoiceRecord, refToday = todayISO()): number {
  return daysBetweenISO(refToday, invoice.dueDate);
}
