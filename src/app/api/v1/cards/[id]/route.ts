import { z } from "zod";
import { requireSessionUser } from "@/server/auth/session";
import { AppError, handleRouteError, ok } from "@/server/http";
import { getRepository } from "@/server/storage/repository";

const patchCardSchema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  institution: z.string().trim().min(2).max(60).optional(),
  limitCents: z.number().int().min(0).optional(),
  closingDay: z.number().int().min(1).max(31).optional(),
  dueDay: z.number().int().min(1).max(31).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireSessionUser();
    const { id } = await context.params;
    const body = patchCardSchema.parse(await request.json());
    const repo = getRepository();
    const existing = await repo.getCreditCard(user.id, id);
    if (!existing) throw new AppError("NOT_FOUND", "Cartão não encontrado.", 404);
    const updated = await repo.saveCreditCard(user.id, { ...existing, ...body });
    return ok(updated);
  } catch (err) {
    return handleRouteError(err, "PATCH /api/v1/cards/[id]");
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
    const deleted = await repo.deleteCreditCard(user.id, id);
    if (!deleted) throw new AppError("NOT_FOUND", "Cartão não encontrado.", 404);
    return ok({ deleted: true });
  } catch (err) {
    return handleRouteError(err, "DELETE /api/v1/cards/[id]");
  }
}
