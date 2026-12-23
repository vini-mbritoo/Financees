import { z } from "zod";
import { isGeminiConfigured } from "@/lib/env";
import { requireSessionUser } from "@/server/auth/session";
import { fail, handleRouteError, ok } from "@/server/http";
import { checkRateLimit } from "@/server/security/rate-limit";
import { askCopilot } from "@/server/services/copilot-service";
import { getRepository } from "@/server/storage/repository";

const askSchema = z.object({
  message: z.string().trim().min(2, "Digite uma pergunta.").max(1000),
  sessionId: z.string().uuid().optional(),
});

export async function GET(request: Request) {
  try {
    const user = await requireSessionUser();
    const repo = getRepository();
    const url = new URL(request.url);
    const sessionId = url.searchParams.get("sessionId");
    const sessions = await repo.listChatSessions(user.id);
    const activeId = sessionId ?? sessions[0]?.id ?? null;
    const messages = activeId ? await repo.listChatMessages(user.id, activeId) : [];
    return ok({
      sessions,
      activeSessionId: activeId,
      messages,
      providerMode: isGeminiConfigured() ? "gemini" : "local-analyst",
    });
  } catch (err) {
    return handleRouteError(err, "GET /api/v1/chat");
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireSessionUser();
    const rl = checkRateLimit(`chat:${user.id}`, 30, 60_000);
    if (!rl.allowed) {
      return fail(
        "RATE_LIMITED",
        "Você atingiu o limite temporário de mensagens. Aguarde alguns segundos.",
        429,
        { "Retry-After": String(rl.retryAfterSeconds) },
      );
    }
    const body = askSchema.parse(await request.json());
    const result = await askCopilot(getRepository(), user.id, body.message, body.sessionId);
    return ok(result, 201);
  } catch (err) {
    return handleRouteError(err, "POST /api/v1/chat");
  }
}
