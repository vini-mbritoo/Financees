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
    const deleted = await getRepository().deleteConnection(user.id, id);
    if (!deleted) throw new AppError("NOT_FOUND", "Conexão não encontrada.", 404);
    return ok({ revoked: true });
  } catch (err) {
    return handleRouteError(err, "DELETE /api/v1/connections/[id]");
  }
}
