import { z } from "zod";
import { clearLocalSessionCookie, requireSessionUser } from "@/server/auth/session";
import { handleRouteError, ok } from "@/server/http";
import { getRepository } from "@/server/storage/repository";

const confirmSchema = z.object({
  confirmText: z.literal("EXCLUIR"),
});

export async function DELETE(request: Request) {
  try {
    const user = await requireSessionUser();
    confirmSchema.parse(await request.json());
    await getRepository().deleteUserCompletely(user.id);
    await clearLocalSessionCookie();
    return ok({ deleted: true });
  } catch (err) {
    return handleRouteError(err, "DELETE /api/v1/settings/account");
  }
}
