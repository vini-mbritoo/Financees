import os from "node:os";
import path from "node:path";
import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { LocalFileRepository } from "@/server/storage/local-repository";

describe("tenant isolation (IDOR prevention)", () => {
  it("prevents User B from reading, mutating, or deleting User A data", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "financees-tenant-test-"));
    const repo = new LocalFileRepository(path.join(dir, "store.json"));

    const accA = await repo.saveAccount("user-A", {
      id: "acc-user-a",
      userId: "user-A",
      connectionId: null,
      name: "Conta Secreta A",
      institution: "Nubank",
      type: "checking",
      balanceCents: 999_900,
      currency: "BRL",
      includeInNetWorth: true,
      color: "#34D399",
      externalAccountId: null,
      archivedAt: null,
      createdAt: new Date().toISOString(),
    });

    expect(await repo.listAccounts("user-B")).toEqual([]);
    expect(await repo.getAccount("user-B", accA.id)).toBeNull();
    expect(await repo.deleteAccount("user-B", accA.id)).toBe(false);
    await expect(
      repo.saveAccount("user-B", { ...accA, balanceCents: 0 }),
    ).rejects.toThrow("FORBIDDEN");

    // Confirma que os dados de A permanecem íntegros
    expect((await repo.getAccount("user-A", accA.id))?.balanceCents).toBe(999_900);
  });
});
