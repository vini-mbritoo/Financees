import crypto from "node:crypto";
import { z } from "zod";
import { requireSessionUser } from "@/server/auth/session";
import { handleRouteError, ok } from "@/server/http";
import { getRepository } from "@/server/storage/repository";

const createGoalSchema = z.object({
  name: z.string().trim().min(2).max(80),
  kind: z.enum(["emergency_fund", "purchase", "retirement", "debt_payoff", "custom"]),
  targetCents: z.number().int().positive(),
  currentCents: z.number().int().min(0).default(0),
  targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  linkedInvestmentIds: z.array(z.string().uuid()).default([]),
});

export async function GET() {
  try {
    const user = await requireSessionUser();
    return ok(await getRepository().listGoals(user.id));
  } catch (err) {
    return handleRouteError(err, "GET /api/v1/goals");
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireSessionUser();
    const body = createGoalSchema.parse(await request.json());
    const saved = await getRepository().saveGoal(user.id, {
      id: crypto.randomUUID(),
      userId: user.id,
      name: body.name,
      kind: body.kind,
      targetCents: body.targetCents,
      currentCents: body.currentCents,
      targetDate: body.targetDate ?? null,
      linkedInvestmentIds: body.linkedInvestmentIds,
      createdAt: new Date().toISOString(),
    });
    return ok(saved, 201);
  } catch (err) {
    return handleRouteError(err, "POST /api/v1/goals");
  }
}
