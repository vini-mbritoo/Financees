import { requireSessionUser } from "@/server/auth/session";
import { handleRouteError, ok } from "@/server/http";
import { seedDemoDataForUser } from "@/server/services/demo-seed-service";
import { getRepository } from "@/server/storage/repository";

export async function POST() {
  try {
    const user = await requireSessionUser();
    const repo = getRepository();
    const result = await seedDemoDataForUser(repo, user.id);
    return ok(result);
  } catch (err) {
    return handleRouteError(err, "POST /api/v1/demo/seed");
  }
}
