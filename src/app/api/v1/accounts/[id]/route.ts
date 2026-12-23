import { z } from "zod";
import { requireSessionUser } from "@/server/auth/session";
import { AppError, handleRouteError, ok } from "@/server/http";
import { getRepository } from "@/server/storage/repository";

const patchAccountSchema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  institution: z.string().trim().min(2).max(60).optional(),
  type: z.enum(["checking", "savings", "wallet", "brokerage"]).optional(),
  balanceCents: z.number().int().finite().optional(),
  includeInNetWorth: z.boolean().optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireSessionUser();
    const { id } = await context.params;
    const body = patchAccountSchema.parse(await request.json());
    const repo = getRepository();
    const existing = await repo.getAccount(user.id, id);
    if (!existing) throw new AppError("NOT_FOUND", "Conta não encontrada.", 404);
    const updated = await repo.saveAccount(user.id, { ...existing, ...body });
    return ok(updated);
  } catch (err) {
    return handleRouteError(err, "PATCH /api/v1/accounts/[id]");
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
    const deleted = await repo.deleteAccount(user.id, id);
    if (!deleted) throw new AppError("NOT_FOUND", "Conta não encontrada.", 404);
    return ok({ deleted: true });
  } catch (err) {
    return handleRouteError(err, "DELETE /api/v1/accounts/[id]");
  }
}
