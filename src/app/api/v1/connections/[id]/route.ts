import { z } from "zod";
import { detectBankBrand } from "@/lib/bank-brands";
import { requireSessionUser } from "@/server/auth/session";
import { AppError, handleRouteError, ok } from "@/server/http";
import { getRepository } from "@/server/storage/repository";

const patchConnectionSchema = z.object({
  institutionName: z.string().trim().min(2).max(80),
});

function isGenericInstitution(name: string | null | undefined): boolean {
  if (!name) return true;
  const t = name.trim();
  return t.length === 0 || t === "MeuPluggy" || t === "Instituição Open Finance";
}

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

    const brand = detectBankBrand(body.institutionName);
    const [accounts, cards, investments] = await Promise.all([
      repo.listAccounts(user.id),
      repo.listCreditCards(user.id),
      repo.listInvestments(user.id),
    ]);

    const updates: Promise<unknown>[] = [];
    for (const acc of accounts) {
      if (acc.connectionId !== existing.id) continue;
      const shouldRenameInst = isGenericInstitution(acc.institution);
      const shouldRecolor =
        brand.isKnown && (acc.color === "#D4B475" || acc.color === "#34D399");
      if (shouldRenameInst || shouldRecolor) {
        updates.push(
          repo.saveAccount(user.id, {
            ...acc,
            institution: shouldRenameInst ? body.institutionName : acc.institution,
            color: shouldRecolor ? brand.accentColor : acc.color,
          }),
        );
      }
    }

    for (const card of cards) {
      if (card.connectionId !== existing.id) continue;
      const shouldRenameInst = isGenericInstitution(card.institution);
      const shouldRecolor =
        brand.isKnown && (card.color === "#D4B475" || card.color === "#34D399");
      if (shouldRenameInst || shouldRecolor) {
        updates.push(
          repo.saveCreditCard(user.id, {
            ...card,
            institution: shouldRenameInst ? body.institutionName : card.institution,
            color: shouldRecolor ? brand.accentColor : card.color,
          }),
        );
      }
    }

    for (const inv of investments) {
      if (inv.connectionId !== existing.id) continue;
      if (isGenericInstitution(inv.institution)) {
        updates.push(
          repo.saveInvestment(user.id, {
            ...inv,
            institution: body.institutionName,
          }),
        );
      }
    }

    if (updates.length > 0) {
      await Promise.all(updates);
    }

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
