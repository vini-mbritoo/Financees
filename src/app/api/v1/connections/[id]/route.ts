import { z } from "zod";
import { requireSessionUser } from "@/server/auth/session";
import { AppError, handleRouteError, ok } from "@/server/http";
import { getRepository } from "@/server/storage/repository";

const patchConnectionSchema = z.object({
  institutionName: z.string().trim().min(2).max(80),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireSessionUser();
    const { id } = await context.params;
    const body = patchConnectionSchema.parse(await request.json());
    const repo = getRepository();
    const list = await repo.listConnections(user.id);
    const existing = list.find((c) => c.id === id);
    if (!existing) throw new AppError("NOT_FOUND", "Conexão não encontrada.", 404);
    const updated = await repo.saveConnection(user.id, {
      ...existing,
      institutionName: body.institutionName,
    });
    return ok(updated);
  } catch (err) {
    return handleRouteError(err, "PATCH /api/v1/connections/[id]");
  }
}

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
