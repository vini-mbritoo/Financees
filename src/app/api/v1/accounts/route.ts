import crypto from "node:crypto";
import { z } from "zod";
import { requireSessionUser } from "@/server/auth/session";
import { handleRouteError, ok } from "@/server/http";
import { getRepository } from "@/server/storage/repository";

const createAccountSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome da conta.").max(60),
  institution: z.string().trim().min(2, "Informe a instituição.").max(60),
  type: z.enum(["checking", "savings", "wallet", "brokerage"]),
  balanceCents: z.number().int().finite(),
  includeInNetWorth: z.boolean().default(true),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#34D399"),
});

export async function GET() {
  try {
    const user = await requireSessionUser();
    const repo = getRepository();
    const accounts = await repo.listAccounts(user.id);
    return ok(accounts);
  } catch (err) {
    return handleRouteError(err, "GET /api/v1/accounts");
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireSessionUser();
    const body = createAccountSchema.parse(await request.json());
    const repo = getRepository();
    const account = await repo.saveAccount(user.id, {
      id: crypto.randomUUID(),
      userId: user.id,
      connectionId: null,
      name: body.name,
      institution: body.institution,
      type: body.type,
      balanceCents: body.balanceCents,
      currency: "BRL",
      includeInNetWorth: body.includeInNetWorth,
      color: body.color,
      externalAccountId: null,
      archivedAt: null,
      createdAt: new Date().toISOString(),
    });
    return ok(account, 201);
  } catch (err) {
    return handleRouteError(err, "POST /api/v1/accounts");
  }
}
