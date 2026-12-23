import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { logger } from "@/server/security/logger";

export function ok<T>(data: T, status = 200) {
  return NextResponse.json(
    { data, error: null },
    {
      status,
      headers: { "Cache-Control": "private, no-store" },
    },
  );
}

export function fail(code: string, message: string, status = 400, headers?: HeadersInit) {
  return NextResponse.json(
    { data: null, error: { code, message } },
    {
      status,
      headers: {
        "Cache-Control": "private, no-store",
        ...(headers ?? {}),
      },
    },
  );
}

export class AppError extends Error {
  constructor(
    public code: string,
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

export function handleRouteError(err: unknown, context: string) {
  if (err instanceof AppError) {
    return fail(err.code, err.message, err.status);
  }
  if (err instanceof ZodError) {
    const first = err.issues[0];
    return fail(
      "VALIDATION_ERROR",
      first ? `${first.path.join(".") || "campo"}: ${first.message}` : "Dados inválidos.",
      400,
    );
  }
  logger.error("api_unhandled_error", {
    context,
    message: err instanceof Error ? err.message : "unknown_error",
  });
  return fail("INTERNAL_ERROR", "Ocorreu um erro interno ao processar sua solicitação.", 500);
}
