import { z } from "zod";
import { todayISO } from "@/lib/dates";
import { requireSessionUser } from "@/server/auth/session";
import { handleRouteError, ok } from "@/server/http";
import { refreshUserInsights } from "@/server/services/insights-engine";
import { createManualTransaction } from "@/server/services/transactions-service";
import { getRepository } from "@/server/storage/repository";

const createTxSchema = z.object({
  type: z.enum(["income", "expense", "transfer"]),
  amountCents: z.number().int().positive("Valor deve ser maior que zero."),
  description: z.string().trim().min(2, "Descreva o lançamento.").max(140),
  occurredAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).default(todayISO()),
  accountId: z.string().uuid().nullable().optional(),
  toAccountId: z.string().uuid().nullable().optional(),
  creditCardId: z.string().uuid().nullable().optional(),
  categoryId: z.string().uuid().nullable().optional(),
  installments: z.number().int().min(1).max(36).default(1),
  notes: z.string().max(400).nullable().optional(),
});

export async function GET(request: Request) {
  try {
    const user = await requireSessionUser();
    const repo = getRepository();
    const url = new URL(request.url);
    const month = url.searchParams.get("month");
    const type = url.searchParams.get("type");
    const accountId = url.searchParams.get("accountId");
    const creditCardId = url.searchParams.get("creditCardId");
    const categoryId = url.searchParams.get("categoryId");
    const q = (url.searchParams.get("q") ?? "").trim().toLowerCase();

    const [transactions, accounts, cards, categories] = await Promise.all([
      repo.listTransactions(user.id),
      repo.listAccounts(user.id),
      repo.listCreditCards(user.id),
      repo.listCategories(user.id),
    ]);

    const filtered = transactions.filter((t) => {
      if (month && !t.competenceDate.startsWith(month) && !t.occurredAt.startsWith(month)) return false;
      if (type && type !== "all" && t.type !== type) return false;
      if (accountId && t.accountId !== accountId) return false;
      if (creditCardId && t.creditCardId !== creditCardId) return false;
      if (categoryId && t.categoryId !== categoryId) return false;
      if (q && !t.description.toLowerCase().includes(q) && !t.merchantNormalized.includes(q)) return false;
      return true;
    });

    return ok({ transactions: filtered, accounts, creditCards: cards, categories });
  } catch (err) {
    return handleRouteError(err, "GET /api/v1/transactions");
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireSessionUser();
    const body = createTxSchema.parse(await request.json());
    const repo = getRepository();
    const result = await createManualTransaction(repo, user.id, body);
    await refreshUserInsights(repo, user.id);
    return ok(result, 201);
  } catch (err) {
    return handleRouteError(err, "POST /api/v1/transactions");
  }
}
