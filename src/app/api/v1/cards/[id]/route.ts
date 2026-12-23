import { requireSessionUser } from "@/server/auth/session";
import { AppError, handleRouteError, ok } from "@/server/http";
import { getRepository } from "@/server/storage/repository";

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
