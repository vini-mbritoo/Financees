import crypto from "node:crypto";
import { normalizeMerchant } from "@/lib/format";
import { AppError } from "@/server/http";
import type { FinanceRepository } from "@/server/storage/interface";
import type { TransactionRecord } from "@/server/storage/types";
import { createCardPurchase, recalculateCardInvoices } from "./credit-card-engine";

export async function createManualTransaction(
  repo: FinanceRepository,
  userId: string,
  input: {
    type: "income" | "expense" | "transfer";
    amountCents: number;
    description: string;
    occurredAt: string;
    accountId?: string | null;
    toAccountId?: string | null;
    creditCardId?: string | null;
    categoryId?: string | null;
    installments?: number;
    notes?: string | null;
  },
): Promise<{
  transactions: TransactionRecord[];
  overLimitWarning?: boolean;
  availableAfterCents?: number;
}> {
  if (input.amountCents <= 0) {
    throw new AppError("INVALID_AMOUNT", "Informe um valor maior que zero.", 400);
  }

  // Compra no cartão de crédito (com ou sem parcelas)
  if (input.creditCardId) {
    if (input.type !== "expense") {
      throw new AppError("INVALID_OPERATION", "Lançamentos em cartão devem ser do tipo despesa.", 400);
    }
    return createCardPurchase(repo, userId, {
      cardId: input.creditCardId,
      description: input.description,
      totalAmountCents: input.amountCents,
      occurredAt: input.occurredAt,
      categoryId: input.categoryId ?? null,
      installments: Math.max(1, Math.min(36, input.installments ?? 1)),
      notes: input.notes ?? null,
    });
  }

  // Transferência entre contas
  if (input.type === "transfer") {
    if (!input.accountId || !input.toAccountId) {
      throw new AppError("MISSING_ACCOUNTS", "Selecione as contas de origem e destino.", 400);
    }
    if (input.accountId === input.toAccountId) {
      throw new AppError("SAME_ACCOUNT", "As contas de origem e destino precisam ser diferentes.", 400);
    }
    const [fromAcc, toAcc] = await Promise.all([
      repo.getAccount(userId, input.accountId),
      repo.getAccount(userId, input.toAccountId),
    ]);
    if (!fromAcc || !toAcc) {
      throw new AppError("ACCOUNT_NOT_FOUND", "Conta não encontrada.", 404);
    }

    const groupId = crypto.randomUUID();
    const nowIso = new Date().toISOString();
    const transferCatId = "10000000-0000-4000-8000-000000000020";

    const outTx: TransactionRecord = {
      id: crypto.randomUUID(),
      userId,
      accountId: fromAcc.id,
      creditCardId: null,
      invoiceId: null,
      categoryId: transferCatId,
      type: "transfer",
      amountCents: input.amountCents,
      description: `${input.description.trim()} → ${toAcc.name}`,
      merchantNormalized: normalizeMerchant(input.description),
      occurredAt: input.occurredAt,
      competenceDate: input.occurredAt,
      installmentGroupId: null,
      installmentNumber: null,
      installmentTotal: null,
      transferGroupId: groupId,
      status: "posted",
      source: "manual",
      externalId: null,
      importBatchId: null,
      notes: input.notes ?? "Saída de transferência",
      createdAt: nowIso,
    };

    await repo.saveAccount(userId, { ...fromAcc, balanceCents: fromAcc.balanceCents - input.amountCents });
    await repo.saveAccount(userId, { ...toAcc, balanceCents: toAcc.balanceCents + input.amountCents });
    await repo.saveTransaction(userId, outTx);

    return { transactions: [outTx] };
  }

  // Receita ou despesa em conta
  if (!input.accountId) {
    throw new AppError("MISSING_ACCOUNT", "Selecione uma conta ou cartão de crédito.", 400);
  }
  const account = await repo.getAccount(userId, input.accountId);
  if (!account) {
    throw new AppError("ACCOUNT_NOT_FOUND", "Conta não encontrada.", 404);
  }

  const delta = input.type === "income" ? input.amountCents : -input.amountCents;
  await repo.saveAccount(userId, {
    ...account,
    balanceCents: account.balanceCents + delta,
  });

  const tx: TransactionRecord = {
    id: crypto.randomUUID(),
    userId,
    accountId: account.id,
    creditCardId: null,
    invoiceId: null,
    categoryId: input.categoryId ?? null,
    type: input.type,
    amountCents: input.amountCents,
    description: input.description.trim(),
    merchantNormalized: normalizeMerchant(input.description),
    occurredAt: input.occurredAt,
    competenceDate: input.occurredAt,
    installmentGroupId: null,
    installmentNumber: null,
    installmentTotal: null,
    transferGroupId: null,
    status: "posted",
    source: "manual",
    externalId: null,
    importBatchId: null,
    notes: input.notes ?? null,
    createdAt: new Date().toISOString(),
  };
  await repo.saveTransaction(userId, tx);

  return { transactions: [tx] };
}

export async function deleteTransactionSafely(
  repo: FinanceRepository,
  userId: string,
  txId: string,
): Promise<boolean> {
  const tx = await repo.getTransaction(userId, txId);
  if (!tx) return false;

  if (tx.accountId && (tx.type === "income" || tx.type === "expense")) {
    const account = await repo.getAccount(userId, tx.accountId);
    if (account) {
      const reverseDelta = tx.type === "income" ? -tx.amountCents : tx.amountCents;
      await repo.saveAccount(userId, {
        ...account,
        balanceCents: account.balanceCents + reverseDelta,
      });
    }
  }

  const deleted = await repo.deleteTransaction(userId, txId);
  if (deleted && tx.creditCardId) {
    await recalculateCardInvoices(repo, userId, tx.creditCardId);
  }
  return deleted;
}
