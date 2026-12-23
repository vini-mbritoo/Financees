import { z } from "zod";
import { isPluggyConfigured } from "@/lib/env";
import { requireSessionUser } from "@/server/auth/session";
import { handleRouteError, ok } from "@/server/http";
import { syncAllUserPluggyConnections } from "@/server/services/open-finance-pluggy";
import { getRepository } from "@/server/storage/repository";

const syncAllSchema = z
  .object({
    force: z.boolean().optional().default(false),
    minAgeMinutes: z.number().int().min(0).max(60).optional().default(5),
  })
  .optional();

export async function POST(request: Request) {
  try {
    const user = await requireSessionUser();
    if (!isPluggyConfigured()) {
      return ok({
        totalConnections: 0,
        syncedCount: 0,
        skippedCount: 0,
        failedCount: 0,
        lastSyncedAt: null,
      });
    }

    let rawBody: unknown = {};
    try {
      const text = await request.text();
      if (text.trim().length > 0) rawBody = JSON.parse(text);
    } catch {
      rawBody = {};
    }

    const parsed = syncAllSchema.parse(rawBody) ?? { force: false, minAgeMinutes: 5 };
    const result = await syncAllUserPluggyConnections(getRepository(), user.id, parsed);
    return ok(result);
  } catch (err) {
    return handleRouteError(err, "POST /api/v1/open-finance/sync-all");
  }
}
