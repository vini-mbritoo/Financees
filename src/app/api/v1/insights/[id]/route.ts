import { z } from "zod";
import { requireSessionUser } from "@/server/auth/session";
import { AppError, handleRouteError, ok } from "@/server/http";
import { getRepository } from "@/server/storage/repository";

const patchInsightSchema = z.object({
  status: z.enum(["unread", "read", "dismissed", "resolved"]),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireSessionUser();
    const { id } = await context.params;
    const body = patchInsightSchema.parse(await request.json());
    const repo = getRepository();
    const list = await repo.listInsights(user.id);
    const existing = list.find((i) => i.id === id);
    if (!existing) throw new AppError("NOT_FOUND", "Insight não encontrado.", 404);
    const updated = await repo.saveInsight(user.id, { ...existing, status: body.status });
    return ok(updated);
  } catch (err) {
    return handleRouteError(err, "PATCH /api/v1/insights/[id]");
  }
}
