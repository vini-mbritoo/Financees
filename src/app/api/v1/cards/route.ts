import crypto from "node:crypto";
import { z } from "zod";
import { currentMonthKey } from "@/lib/dates";
import { requireSessionUser } from "@/server/auth/session";
import { handleRouteError, ok } from "@/server/http";
import { buildCardSummary } from "@/server/services/credit-card-engine";
import { getRepository } from "@/server/storage/repository";

const createCardSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome do cartão.").max(60),
  institution: z.string().trim().min(2, "Informe o banco emissor.").max(60),
  brand: z.string().trim().min(2).max(30).default("Mastercard"),
  last4: z.string().regex(/^\d{4}$/, "Informe os 4 últimos dígitos.").default("0000"),
  limitCents: z.number().int().min(0),
  closingDay: z.number().int().min(1).max(31),
  dueDay: z.number().int().min(1).max(31),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#34D399"),
  defaultAccountId: z.string().uuid().nullable().optional(),
});

export async function GET(request: Request) {
  try {
    const user = await requireSessionUser();
    const repo = getRepository();
    const url = new URL(request.url);
    const month = url.searchParams.get("month") || currentMonthKey();

    const [cards, invoices, transactions, accounts, categories] = await Promise.all([
      repo.listCreditCards(user.id),
      repo.listInvoices(user.id),
      repo.listTransactions(user.id),
      repo.listAccounts(user.id),
      repo.listCategories(user.id),
    ]);

    const summaries = cards.map((card) =>
      buildCardSummary(card, invoices, transactions, month),
    );

    return ok({
      cards: summaries,
      accounts,
      categories,
      totals: {
        limitCents: summaries.reduce((s, c) => s + c.card.limitCents, 0),
        usedCents: summaries.reduce((s, c) => s + c.usedCents, 0),
        availableCents: summaries.reduce((s, c) => s + c.availableCents, 0),
      },
    });
  } catch (err) {
    return handleRouteError(err, "GET /api/v1/cards");
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireSessionUser();
    const body = createCardSchema.parse(await request.json());
    const repo = getRepository();
    const card = await repo.saveCreditCard(user.id, {
      id: crypto.randomUUID(),
      userId: user.id,
      connectionId: null,
      name: body.name,
      institution: body.institution,
      brand: body.brand,
      last4: body.last4,
      limitCents: body.limitCents,
      closingDay: body.closingDay,
      dueDay: body.dueDay,
      color: body.color,
      defaultAccountId: body.defaultAccountId ?? null,
      externalCardId: null,
      archivedAt: null,
      createdAt: new Date().toISOString(),
    });
    return ok(card, 201);
  } catch (err) {
    return handleRouteError(err, "POST /api/v1/cards");
  }
}
