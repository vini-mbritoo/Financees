import { z } from "zod";
import { todayISO } from "@/lib/dates";
import { requireSessionUser } from "@/server/auth/session";
import { handleRouteError, ok } from "@/server/http";
import { payCardInvoice } from "@/server/services/credit-card-engine";
import { refreshUserInsights } from "@/server/services/insights-engine";
import { getRepository } from "@/server/storage/repository";

const paySchema = z.object({
  accountId: z.string().uuid("Selecione uma conta válida."),
  amountCents: z.number().int().positive("Valor deve ser maior que zero."),
  paidAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).default(todayISO()),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string; invoiceId: string }> },
) {
  try {
    const user = await requireSessionUser();
    const { id, invoiceId } = await context.params;
    const body = paySchema.parse(await request.json());
    const repo = getRepository();
    const result = await payCardInvoice(repo, user.id, {
      cardId: id,
      invoiceId,
      accountId: body.accountId,
      amountCents: body.amountCents,
      paidAt: body.paidAt,
    });
    await refreshUserInsights(repo, user.id);
    return ok(result);
  } catch (err) {
    return handleRouteError(err, "POST /api/v1/cards/[id]/invoices/[invoiceId]/pay");
  }
}
