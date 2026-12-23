import { isGeminiConfigured, isPluggyConfigured, isSupabaseConfigured } from "@/lib/env";
import { requireSessionUser } from "@/server/auth/session";
import { handleRouteError, ok } from "@/server/http";
import { getRepository } from "@/server/storage/repository";

export async function GET() {
  try {
    const user = await requireSessionUser();
    const repo = getRepository();
    const [connections, importBatches, accounts, creditCards] = await Promise.all([
      repo.listConnections(user.id),
      repo.listImportBatches(user.id),
      repo.listAccounts(user.id),
      repo.listCreditCards(user.id),
    ]);
    return ok({
      connections,
      importBatches,
      accounts,
      creditCards,
      integrations: {
        pluggyConfigured: isPluggyConfigured(),
        supabaseConfigured: isSupabaseConfigured(),
        geminiConfigured: isGeminiConfigured(),
      },
    });
  } catch (err) {
    return handleRouteError(err, "GET /api/v1/connections");
  }
}
