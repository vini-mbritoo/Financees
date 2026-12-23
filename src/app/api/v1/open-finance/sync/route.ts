import { z } from "zod";
import { requireSessionUser } from "@/server/auth/session";
import { handleRouteError, ok } from "@/server/http";
import { syncPluggyItem } from "@/server/services/open-finance-pluggy";
import { getRepository } from "@/server/storage/repository";

const syncSchema = z.object({
  itemId: z.string().trim().min(4).max(120),
});

export async function POST(request: Request) {
  try {
    const user = await requireSessionUser();
    const body = syncSchema.parse(await request.json());
    const result = await syncPluggyItem(getRepository(), user.id, body.itemId);
    return ok(result);
  } catch (err) {
    return handleRouteError(err, "POST /api/v1/open-finance/sync");
  }
}
