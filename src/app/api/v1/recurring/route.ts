import crypto from "node:crypto";
import { z } from "zod";
import { requireSessionUser } from "@/server/auth/session";
import { handleRouteError, ok } from "@/server/http";
import { getRepository } from "@/server/storage/repository";

const createRecurringSchema = z.object({
  name: z.string().trim().min(2).max(80),
  expectedAmountCents: z.number().int().positive(),
  frequency: z.enum(["weekly", "monthly", "yearly"]).default("monthly"),
  dueDay: z.number().int().min(1).max(31),
  isSubscription: z.boolean().default(true),
  categoryId: z.string().uuid().nullable().optional(),
  accountId: z.string().uuid().nullable().optional(),
  creditCardId: z.string().uuid().nullable().optional(),
});

export async function GET() {
  try {
    const user = await requireSessionUser();
    return ok(await getRepository().listRecurringItems(user.id));
  } catch (err) {
    return handleRouteError(err, "GET /api/v1/recurring");
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireSessionUser();
    const body = createRecurringSchema.parse(await request.json());
    const saved = await getRepository().saveRecurringItem(user.id, {
      id: crypto.randomUUID(),
      userId: user.id,
      name: body.name,
      categoryId: body.categoryId ?? null,
      accountId: body.accountId ?? null,
      creditCardId: body.creditCardId ?? null,
      expectedAmountCents: body.expectedAmountCents,
      frequency: body.frequency,
      dueDay: body.dueDay,
      detectedAutomatically: false,
      isSubscription: body.isSubscription,
      active: true,
      createdAt: new Date().toISOString(),
    });
    return ok(saved, 201);
  } catch (err) {
    return handleRouteError(err, "POST /api/v1/recurring");
  }
}
