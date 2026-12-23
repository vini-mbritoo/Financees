import os from "node:os";
import path from "node:path";
import fs from "node:fs";
import { describe, expect, it } from "vitest";
import {
  buildCardSummary,
  createCardPurchase,
  payCardInvoice,
  resolveInvoiceReferenceMonth,
} from "@/server/services/credit-card-engine";
import { LocalFileRepository } from "@/server/storage/local-repository";

function createTempRepo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "financees-card-test-"));
  return new LocalFileRepository(path.join(dir, "store.json"));
}

describe("credit-card-engine", () => {
  it("routes purchases on or after closing day to next invoice month", () => {
    expect(resolveInvoiceReferenceMonth("2026-12-19", 20)).toBe("2026-12");
    expect(resolveInvoiceReferenceMonth("2026-12-20", 20)).toBe("2027-01");
    expect(resolveInvoiceReferenceMonth("2026-12-22", 20)).toBe("2027-01");
    expect(resolveInvoiceReferenceMonth("2026-12-22", 20, 1)).toBe("2027-02");
  });

  it("creates 4x purchase, updates available limit and pays invoice correctly", async () => {
    const repo = createTempRepo();
    const userId = "user-card-test";

    const acc = await repo.saveAccount(userId, {
      id: "acc-1",
      userId,
      connectionId: null,
      name: "Conta",
      institution: "Banco",
      type: "checking",
      balanceCents: 200_000,
      currency: "BRL",
      includeInNetWorth: true,
      color: "#34D399",
      externalAccountId: null,
      archivedAt: null,
      createdAt: new Date().toISOString(),
    });

    const card = await repo.saveCreditCard(userId, {
      id: "card-1",
      userId,
      connectionId: null,
      name: "Inter Black",
      institution: "Inter",
      brand: "Mastercard",
      last4: "4821",
      limitCents: 500_000,
      closingDay: 20,
      dueDay: 27,
      color: "#F59E0B",
      defaultAccountId: acc.id,
      externalCardId: null,
      archivedAt: null,
      createdAt: new Date().toISOString(),
    });

    const purchase = await createCardPurchase(repo, userId, {
      cardId: card.id,
      description: "TV 4K",
      totalAmountCents: 120_000,
      occurredAt: "2026-12-22",
      categoryId: null,
      installments: 4,
    });

    expect(purchase.transactions).toHaveLength(4);
    expect(purchase.overLimitWarning).toBe(false);
    expect(purchase.availableAfterCents).toBe(380_000);

    const invoices = await repo.listInvoices(userId, card.id);
    expect(invoices.map((i) => i.referenceMonth)).toEqual([
      "2027-01",
      "2027-02",
      "2027-03",
      "2027-04",
    ]);

    const firstInv = invoices[0];
    expect(firstInv.totalCents).toBe(30_000);

    const paid = await payCardInvoice(repo, userId, {
      cardId: card.id,
      invoiceId: firstInv.id,
      accountId: acc.id,
      amountCents: 30_000,
      paidAt: "2027-01-25",
    });

    expect(paid.remainingCents).toBe(0);
    expect(paid.invoice.status).toBe("paid");

    const accAfter = await repo.getAccount(userId, acc.id);
    expect(accAfter?.balanceCents).toBe(170_000);

    const summary = buildCardSummary(
      card,
      await repo.listInvoices(userId, card.id),
      await repo.listTransactions(userId),
      "2026-12",
      "2026-12-23",
    );
    expect(summary.usedCents).toBe(90_000);
    expect(summary.availableCents).toBe(410_000);
  });
});
