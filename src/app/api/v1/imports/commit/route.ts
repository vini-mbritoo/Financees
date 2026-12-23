import crypto from "node:crypto";
import { z } from "zod";
import { normalizeMerchant } from "@/lib/format";
import { requireSessionUser } from "@/server/auth/session";
import { AppError, handleRouteError, ok } from "@/server/http";
import { recalculateCardInvoices } from "@/server/services/credit-card-engine";
import { refreshUserInsights } from "@/server/services/insights-engine";
import { getRepository } from "@/server/storage/repository";
import type { TransactionRecord } from "@/server/storage/types";

const commitSchema = z.object({
  fileName: z.string().trim().min(1).max(160),
  fileHashSha256: z.string().min(8).max(128),
  accountId: z.string().uuid().nullable().optional(),
  creditCardId: z.string().uuid().nullable().optional(),
  items: z
    .array(
      z.object({
        externalId: z.string().min(1).max(140),
        occurredAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        description: z.string().trim().min(1).max(140),
        amountCents: z.number().int().positive(),
        type: z.enum(["income", "expense"]),
        categoryId: z.string().uuid().nullable().optional(),
      }),
    )
    .min(1)
    .max(2000),
});

export async function POST(request: Request) {
  try {
    const user = await requireSessionUser();
    const body = commitSchema.parse(await request.json());
    if (!body.accountId && !body.creditCardId) {
      throw new AppError("MISSING_TARGET", "Selecione a conta ou cartão de destino.", 400);
    }

    const repo = getRepository();
    if (body.accountId) {
      const acc = await repo.getAccount(user.id, body.accountId);
      if (!acc) throw new AppError("ACCOUNT_NOT_FOUND", "Conta não encontrada.", 404);
    }
    if (body.creditCardId) {
      const card = await repo.getCreditCard(user.id, body.creditCardId);
      if (!card) throw new AppError("CARD_NOT_FOUND", "Cartão não encontrado.", 404);
    }

    const batchId = crypto.randomUUID();
    const nowIso = new Date().toISOString();

    const txs: TransactionRecord[] = body.items.map((item) => ({
      id: crypto.randomUUID(),
      userId: user.id,
      accountId: body.creditCardId ? null : (body.accountId ?? null),
      creditCardId: body.creditCardId ?? null,
      invoiceId: null,
      categoryId: item.categoryId ?? null,
      type: item.type,
      amountCents: item.amountCents,
      description: item.description,
      merchantNormalized: normalizeMerchant(item.description),
      occurredAt: item.occurredAt,
      competenceDate: item.occurredAt,
      installmentGroupId: null,
      installmentNumber: null,
      installmentTotal: null,
      transferGroupId: null,
      status: "posted",
      source: "ofx_csv",
      externalId: item.externalId,
      importBatchId: batchId,
      notes: `Importado de ${body.fileName}`,
      createdAt: nowIso,
    }));

    const { inserted, skipped } = await repo.saveTransactionsBulk(user.id, txs);

    // Atualiza saldo da conta bancária apenas para os lançamentos efetivamente novos
    if (body.accountId && !body.creditCardId && inserted > 0) {
      const acc = await repo.getAccount(user.id, body.accountId);
      if (acc) {
        const persisted = (await repo.listTransactions(user.id)).filter(
          (t) => t.importBatchId === batchId,
        );
        const delta = persisted.reduce(
          (sum, t) => sum + (t.type === "income" ? t.amountCents : -t.amountCents),
          0,
        );
        await repo.saveAccount(user.id, { ...acc, balanceCents: acc.balanceCents + delta });
      }
    }

    if (body.creditCardId) {
      await recalculateCardInvoices(repo, user.id, body.creditCardId);
    }

    await repo.saveImportBatch(user.id, {
      id: batchId,
      userId: user.id,
      source: "ofx_csv",
      fileName: body.fileName,
      fileHashSha256: body.fileHashSha256,
      importedCount: inserted,
      skippedCount: skipped,
      createdAt: nowIso,
    });

    await refreshUserInsights(repo, user.id);

    return ok({ batchId, inserted, skipped }, 201);
  } catch (err) {
    return handleRouteError(err, "POST /api/v1/imports/commit");
  }
}
