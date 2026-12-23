import crypto from "node:crypto";
import { z } from "zod";
import { requireSessionUser } from "@/server/auth/session";
import { handleRouteError, ok } from "@/server/http";
import {
  recordDailyInvestmentSnapshot,
  summarizeInvestments,
} from "@/server/services/investments-service";
import { getRepository } from "@/server/storage/repository";

const createInvestmentSchema = z.object({
  assetClass: z.enum(["fixed_income", "fund", "stock", "fii", "etf", "crypto", "pension", "other"]),
  name: z.string().trim().min(2).max(80),
  ticker: z.string().trim().max(16).nullable().optional(),
  institution: z.string().trim().min(2).max(60),
  quantity: z.string().trim().default("1"),
  investedCents: z.number().int().min(0),
  currentValueCents: z.number().int().min(0),
  liquidityDays: z.number().int().min(0).max(3650).default(0),
  maturityDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  indexer: z.enum(["CDI", "IPCA", "PRE", "VAR"]).nullable().optional(),
  accountId: z.string().uuid().nullable().optional(),
});

export async function GET() {
  try {
    const user = await requireSessionUser();
    const repo = getRepository();
    const [items, snapshots] = await Promise.all([
      repo.listInvestments(user.id),
      repo.listInvestmentSnapshots(user.id),
    ]);
    return ok({ ...summarizeInvestments(items), snapshots });
  } catch (err) {
    return handleRouteError(err, "GET /api/v1/investments");
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireSessionUser();
    const body = createInvestmentSchema.parse(await request.json());
    const repo = getRepository();
    const nowIso = new Date().toISOString();
    const saved = await repo.saveInvestment(user.id, {
      id: crypto.randomUUID(),
      userId: user.id,
      accountId: body.accountId ?? null,
      connectionId: null,
      assetClass: body.assetClass,
      name: body.name,
      ticker: body.ticker ?? null,
      institution: body.institution,
      quantity: body.quantity,
      investedCents: body.investedCents,
      currentValueCents: body.currentValueCents,
      liquidityDays: body.liquidityDays,
      maturityDate: body.maturityDate ?? null,
      indexer: body.indexer ?? null,
      externalInvestmentId: null,
      updatedAt: nowIso,
      createdAt: nowIso,
    });
    await recordDailyInvestmentSnapshot(repo, user.id);
    return ok(saved, 201);
  } catch (err) {
    return handleRouteError(err, "POST /api/v1/investments");
  }
}
