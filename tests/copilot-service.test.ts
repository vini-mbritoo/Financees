import os from "node:os";
import path from "node:path";
import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { askCopilot } from "@/server/services/copilot-service";
import { seedDemoDataForUser } from "@/server/services/demo-seed-service";
import { LocalFileRepository } from "@/server/storage/local-repository";

describe("copilot-service (read-only tools & local analyst)", () => {
  it("answers card invoice and installment simulation questions using real user data", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "financees-copilot-test-"));
    const repo = new LocalFileRepository(path.join(dir, "store.json"));
    const userId = "user-copilot-1";

    await seedDemoDataForUser(repo, userId);

    const cardReply = await askCopilot(repo, userId, "Resumo dos cartões e próximas faturas");
    expect(cardReply.assistantMessage.toolsUsedJson).toContain("getCreditCardsAndFutureInvoices");
    expect(cardReply.assistantMessage.richCardsJson?.length).toBeGreaterThan(0);

    const simReply = await askCopilot(repo, userId, "Simular 2400 em 10x");
    expect(simReply.assistantMessage.toolsUsedJson).toContain("simulateInstallmentImpact");
    expect(simReply.assistantMessage.content).toContain("240,00");
  });
});
