import crypto from "node:crypto";
import { fail, handleRouteError, ok } from "@/server/http";
import { logger } from "@/server/security/logger";
import { verifyPluggyWebhookSignature } from "@/server/services/open-finance-pluggy";
import { getRepository } from "@/server/storage/repository";

export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const signature = request.headers.get("x-pluggy-signature");

    if (!verifyPluggyWebhookSignature(rawBody, signature)) {
      return fail("INVALID_SIGNATURE", "Assinatura de webhook inválida ou não configurada.", 401);
    }

    const payload = JSON.parse(rawBody) as {
      id?: string;
      eventId?: string;
      event?: string;
      itemId?: string;
    };
    const eventId = payload.eventId ?? payload.id;
    if (!eventId) {
      return fail("MISSING_EVENT_ID", "Identificador de evento ausente.", 400);
    }

    const repo = getRepository();
    if (await repo.hasWebhookEvent("pluggy", eventId)) {
      return ok({ status: "duplicate_ignored" });
    }

    const payloadHash = crypto.createHash("sha256").update(rawBody).digest("hex");
    await repo.recordWebhookEvent("pluggy", eventId, payloadHash);
    logger.info("pluggy_webhook_received", { event: payload.event ?? "unknown", eventId });

    return ok({ status: "accepted" });
  } catch (err) {
    return handleRouteError(err, "POST /api/v1/webhooks/pluggy");
  }
}
