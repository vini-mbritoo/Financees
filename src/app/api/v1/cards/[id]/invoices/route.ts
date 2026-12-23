import { currentMonthKey } from "@/lib/dates";
import { requireSessionUser } from "@/server/auth/session";
import { AppError, handleRouteError, ok } from "@/server/http";
import { buildCardSummary } from "@/server/services/credit-card-engine";
import { getRepository } from "@/server/storage/repository";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireSessionUser();
    const { id } = await context.params;
    const url = new URL(request.url);
    const month = url.searchParams.get("month") || currentMonthKey();

    const repo = getRepository();
    const card = await repo.getCreditCard(user.id, id);
    if (!card) throw new AppError("CARD_NOT_FOUND", "Cartão não encontrado.", 404);

    const [invoices, txs] = await Promise.all([
      repo.listInvoices(user.id, id),
      repo.listTransactions(user.id),
    ]);
    const summary = buildCardSummary(card, invoices, txs, month);
    const invoiceTransactions = txs.filter(
      (t) =>
        t.creditCardId === id &&
        t.type === "expense" &&
        t.competenceDate.slice(0, 7) === month,
    );

    return ok({ summary, invoiceTransactions });
  } catch (err) {
    return handleRouteError(err, "GET /api/v1/cards/[id]/invoices");
  }
}
