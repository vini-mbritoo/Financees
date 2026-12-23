import { getAppBaseUrl } from "@/lib/env";
import { requireSessionUser } from "@/server/auth/session";
import { handleRouteError, ok } from "@/server/http";
import { createPluggyConnectToken } from "@/server/services/open-finance-pluggy";

export async function POST(request: Request) {
  try {
    const user = await requireSessionUser();
    const webhookUrl = `${getAppBaseUrl(request)}/api/v1/webhooks/pluggy`;
    const token = await createPluggyConnectToken(user.id, webhookUrl);
    return ok(token);
  } catch (err) {
    return handleRouteError(err, "POST /api/v1/open-finance/connect-token");
  }
}
