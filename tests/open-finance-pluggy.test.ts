import { describe, expect, it } from "vitest";
import {
  mapPluggyAssetClass,
  normalizePluggyTransaction,
} from "@/server/services/open-finance-pluggy";
import { DEFAULT_SYSTEM_CATEGORIES } from "@/server/storage/defaults";

describe("open-finance-pluggy mapping", () => {
  it("maps Pluggy investment types into Financees asset classes", () => {
    expect(mapPluggyAssetClass("FIXED_INCOME")).toBe("fixed_income");
    expect(mapPluggyAssetClass("MUTUAL_FUND")).toBe("fund");
    expect(mapPluggyAssetClass("EQUITY")).toBe("stock");
    expect(mapPluggyAssetClass("ETF")).toBe("etf");
    expect(mapPluggyAssetClass("REAL_ESTATE_FUND")).toBe("fii");
    expect(mapPluggyAssetClass("UNKNOWN")).toBe("other");
  });

  it("normalizes bank and credit card transactions idempotently", () => {
    const bankTx = normalizePluggyTransaction(
      {
        id: "tx-bank-1",
        description: "Supermercado Carrefour",
        amount: -185.5,
        date: "2026-12-20T14:00:00Z",
        type: "DEBIT",
        status: "POSTED",
      },
      {
        userId: "user-1",
        accountId: "acc-1",
        creditCardId: null,
        categories: DEFAULT_SYSTEM_CATEGORIES,
      },
    );
    expect(bankTx?.externalId).toBe("pluggy:tx-bank-1");
    expect(bankTx?.type).toBe("expense");
    expect(bankTx?.amountCents).toBe(18550);
    expect(bankTx?.source).toBe("pluggy");

    const cardTx = normalizePluggyTransaction(
      {
        id: "tx-card-1",
        description: "Restaurante Oliva",
        amount: 120.4,
        date: "2026-12-21T20:00:00Z",
      },
      {
        userId: "user-1",
        accountId: null,
        creditCardId: "card-1",
        categories: DEFAULT_SYSTEM_CATEGORIES,
      },
    );
    expect(cardTx?.type).toBe("expense");
    expect(cardTx?.amountCents).toBe(12040);
    expect(cardTx?.creditCardId).toBe("card-1");
  });
});
