import { z } from "zod";
import { requireSessionUser } from "@/server/auth/session";
import { fail, handleRouteError, ok } from "@/server/http";
import { checkRateLimit } from "@/server/security/rate-limit";
import { parseStatementFile } from "@/server/services/import-parser";
import { getRepository } from "@/server/storage/repository";

const previewSchema = z.object({
  fileName: z.string().trim().min(1).max(160),
  content: z.string().min(10, "O arquivo está vazio ou incompleto.").max(2_000_000),
});

export async function POST(request: Request) {
  try {
    const user = await requireSessionUser();
    const rl = checkRateLimit(`import:${user.id}`, 15, 60_000);
    if (!rl.allowed) {
      return fail("RATE_LIMITED", "Muitas importações seguidas. Aguarde 1 minuto.", 429);
    }
    const body = previewSchema.parse(await request.json());
    const repo = getRepository();
    const [categories, existingTxs] = await Promise.all([
      repo.listCategories(user.id),
      repo.listTransactions(user.id),
    ]);

    const parsed = parseStatementFile(body.fileName, body.content, categories);
    const existingKeys = new Set(
      existingTxs
        .filter((t) => t.source === "ofx_csv" && t.externalId)
        .map((t) => t.externalId!),
    );

    const previewItems = parsed.items.map((item) => ({
      ...item,
      duplicate: existingKeys.has(item.externalId),
    }));

    return ok({
      format: parsed.format,
      fileName: body.fileName,
      fileHashSha256: parsed.fileHashSha256,
      totalFound: previewItems.length,
      newCount: previewItems.filter((i) => !i.duplicate).length,
      duplicateCount: previewItems.filter((i) => i.duplicate).length,
      items: previewItems,
    });
  } catch (err) {
    return handleRouteError(err, "POST /api/v1/imports/preview");
  }
}
