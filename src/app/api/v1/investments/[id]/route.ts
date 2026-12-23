import { z } from "zod";
import { requireSessionUser } from "@/server/auth/session";
import { AppError, handleRouteError, ok } from "@/server/http";
import { recordDailyInvestmentSnapshot } from "@/server/services/investments-service";
import { getRepository } from "@/server/storage/repository";

const patchInvSchema = z.object({
  currentValueCents: z.number().int().min(0).optional(),
  investedCents: z.number().int().min(0).optional(),
  name: z.string().trim().min(2).max(80).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireSessionUser();
    const { id } = await context.params;
    const body = patchInvSchema.parse(await request.json());
    const repo = getRepository();
    const existing = await repo.getInvestment(user.id, id);
    if (!existing) throw new AppError("NOT_FOUND", "Ativo não encontrado.", 404);
    const updated = await repo.saveInvestment(user.id, {
      ...existing,
      ...body,
      updatedAt: new Date().toISOString(),
    });
    await recordDailyInvestmentSnapshot(repo, user.id);
    return ok(updated);
  } catch (err) {
    return handleRouteError(err, "PATCH /api/v1/investments/[id]");
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireSessionUser();
    const { id } = await context.params;
    const repo = getRepository();
    const deleted = await repo.deleteInvestment(user.id, id);
    if (!deleted) throw new AppError("NOT_FOUND", "Ativo não encontrado.", 404);
    await recordDailyInvestmentSnapshot(repo, user.id);
    return ok({ deleted: true });
  } catch (err) {
    return handleRouteError(err, "DELETE /api/v1/investments/[id]");
  }
}
