import crypto from "node:crypto";
import { z } from "zod";
import { currentMonthKey } from "@/lib/dates";
import { requireSessionUser } from "@/server/auth/session";
import { handleRouteError, ok } from "@/server/http";
import { buildPlanningSummary } from "@/server/services/planning-service";
import { getRepository } from "@/server/storage/repository";

const createBudgetSchema = z.object({
  categoryId: z.string().uuid(),
  referenceMonth: z.string().regex(/^\d{4}-\d{2}$/).default(currentMonthKey()),
  limitCents: z.number().int().positive(),
  alertThresholdPct: z.number().int().min(10).max(100).default(80),
});

export async function GET(request: Request) {
  try {
    const user = await requireSessionUser();
    const url = new URL(request.url);
    const month = url.searchParams.get("month") || currentMonthKey();
    const repo = getRepository();
    const snapshot = await repo.getUserSnapshot(user.id);
    return ok({
      ...buildPlanningSummary(snapshot, month),
      categories: snapshot.categories,
      investments: snapshot.investments,
    });
  } catch (err) {
    return handleRouteError(err, "GET /api/v1/budgets");
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireSessionUser();
    const body = createBudgetSchema.parse(await request.json());
    const repo = getRepository();
    const saved = await repo.saveBudget(user.id, {
      id: crypto.randomUUID(),
      userId: user.id,
      categoryId: body.categoryId,
      referenceMonth: body.referenceMonth,
      limitCents: body.limitCents,
      alertThresholdPct: body.alertThresholdPct,
      createdAt: new Date().toISOString(),
    });
    return ok(saved, 201);
  } catch (err) {
    return handleRouteError(err, "POST /api/v1/budgets");
  }
}
