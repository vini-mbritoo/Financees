import { getEnv, isDatabaseConfigured, isLocalModeAllowed } from "@/lib/env";
import type { FinanceRepository } from "./interface";
import { LocalFileRepository } from "./local-repository";
import { PostgresDrizzleRepository } from "./postgres-repository";

let singleton: FinanceRepository | null = null;

export function getRepository(): FinanceRepository {
  if (singleton) return singleton;

  if (isDatabaseConfigured()) {
    const url = getEnv().DATABASE_URL!.trim();
    singleton = new PostgresDrizzleRepository(url);
    return singleton;
  }

  if (isLocalModeAllowed()) {
    singleton = new LocalFileRepository();
    return singleton;
  }

  throw new Error(
    "Banco de dados não configurado. Configure DATABASE_URL (novo projeto Supabase) ou defina FINANCEES_ALLOW_LOCAL_MODE=true apenas para uso local.",
  );
}
