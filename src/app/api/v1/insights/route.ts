import { requireSessionUser } from "@/server/auth/session";
import { handleRouteError, ok } from "@/server/http";
import { refreshUserInsights } from "@/server/services/insights-engine";
import { getRepository } from "@/server/storage/repository";

export async function GET() {
  try {
    const user = await requireSessionUser();
    const insights = await refreshUserInsights(getRepository(), user.id);
    return ok(insights);
  } catch (err) {
    return handleRouteError(err, "GET /api/v1/insights");
  }
}
