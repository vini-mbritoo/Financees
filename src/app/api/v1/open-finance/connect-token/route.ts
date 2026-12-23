import { requireSessionUser } from "@/server/auth/session";
import { handleRouteError, ok } from "@/server/http";
import { createPluggyConnectToken } from "@/server/services/open-finance-pluggy";

export async function POST() {
  try {
    const user = await requireSessionUser();
    const token = await createPluggyConnectToken(user.id);
    return ok(token);
  } catch (err) {
    return handleRouteError(err, "POST /api/v1/open-finance/connect-token");
  }
}
