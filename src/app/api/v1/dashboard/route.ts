import { currentMonthKey } from "@/lib/dates";
import { requireSessionUser } from "@/server/auth/session";
import { handleRouteError, ok } from "@/server/http";
import { refreshUserInsights } from "@/server/services/insights-engine";
import { computeNetWorthDashboard } from "@/server/services/net-worth-service";
import { getRepository } from "@/server/storage/repository";

export async function GET(request: Request) {
  try {
    const user = await requireSessionUser();
    const repo = getRepository();
    const url = new URL(request.url);
    const month = url.searchParams.get("month") || currentMonthKey();

    await refreshUserInsights(repo, user.id);
    const snapshot = await repo.getUserSnapshot(user.id);
    const dashboard = computeNetWorthDashboard(snapshot, month);

    return ok({
      ...dashboard,
      user: { id: user.id, fullName: user.fullName, email: user.email, authMode: user.authMode },
      accounts: snapshot.accounts,
      categories: snapshot.categories,
    });
  } catch (err) {
    return handleRouteError(err, "GET /api/v1/dashboard");
  }
}
