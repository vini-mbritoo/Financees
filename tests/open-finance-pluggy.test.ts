import crypto from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import { resetEnvCache } from "@/lib/env";
import {
  mapPluggyAssetClass,
  normalizePluggyTransaction,
  verifyPluggyWebhookSignature,
} from "@/server/services/open-finance-pluggy";
import { DEFAULT_SYSTEM_CATEGORIES } from "@/server/storage/defaults";

afterEach(() => {
  delete process.env.PLUGGY_WEBHOOK_SECRET;
  resetEnvCache();
});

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

  it("maps v2 creditCardMetadata installments and invoice payments", () => {
    const inst1 = normalizePluggyTransaction(
      {
        id: "tx-inst-1",
        description: "Loja Tech 1/6",
        amount: 100,
        date: "2026-12-12T10:00:00Z",
        creditCardMetadata: {
          billForecastDate: "2026-12",
          purchaseDate: "2026-11-11T03:11:31.001Z",
          totalInstallments: 6,
          installmentNumber: 1,
        },
      },
      {
        userId: "user-1",
        accountId: null,
        creditCardId: "card-1",
        categories: DEFAULT_SYSTEM_CATEGORIES,
        closingDay: 3,
      },
    );
    const inst6 = normalizePluggyTransaction(
      {
        id: "tx-inst-6",
        description: "Loja Tech 6/6",
        amount: 100,
        date: "2027-05-12T10:00:00Z",
        creditCardMetadata: {
          billForecastDate: "2027-05",
          purchaseDate: "2026-11-11T03:11:31.001Z",
          totalInstallments: 6,
          installmentNumber: 6,
        },
      },
      {
        userId: "user-1",
        accountId: null,
        creditCardId: "card-1",
        categories: DEFAULT_SYSTEM_CATEGORIES,
        closingDay: 3,
      },
    );

    expect(inst1?.competenceDate).toBe("2026-12-01");
    expect(inst6?.competenceDate).toBe("2027-05-01");
    expect(inst1?.installmentNumber).toBe(1);
    expect(inst1?.installmentTotal).toBe(6);
    expect(inst6?.installmentNumber).toBe(6);
    expect(inst1?.installmentGroupId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-a[0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(inst1?.installmentGroupId).toBe(inst6?.installmentGroupId);

    const paymentTx = normalizePluggyTransaction(
      {
        id: "tx-pay-1",
        description: "Pagamento recebido",
        amount: -850,
        date: "2026-12-10T12:00:00Z",
        type: "CREDIT",
      },
      {
        userId: "user-1",
        accountId: null,
        creditCardId: "card-1",
        categories: DEFAULT_SYSTEM_CATEGORIES,
        closingDay: 3,
      },
    );
    expect(paymentTx?.type).toBe("invoice_payment");
    expect(paymentTx?.amountCents).toBe(85000);
    expect(paymentTx?.categoryId).toBeNull();
  });

  it("verifies official Pluggy t=...,v1=... signature, anti-replay, and custom secret header", () => {
    const secret = "whsec_test_secret_123456";
    process.env.PLUGGY_WEBHOOK_SECRET = secret;
    resetEnvCache();

    const body = JSON.stringify({ eventId: "evt-1", event: "item/updated", itemId: "item-1" });
    const nowTs = Math.floor(Date.now() / 1000);
    const validRawV1 = crypto.createHmac("sha256", secret).update(body).digest("hex");
    const validTsV1 = crypto.createHmac("sha256", secret).update(`${nowTs}.${body}`).digest("hex");

    expect(verifyPluggyWebhookSignature(body, `t=${nowTs},v1=${validRawV1}`)).toBe(true);
    expect(verifyPluggyWebhookSignature(body, `t=${nowTs},v1=${validTsV1}`)).toBe(true);
    expect(verifyPluggyWebhookSignature(body, `t=${nowTs - 600},v1=${validRawV1}`)).toBe(false);
    expect(verifyPluggyWebhookSignature(body, `t=${nowTs},v1=${"0".repeat(64)}`)).toBe(false);
    expect(verifyPluggyWebhookSignature(body, null, `Bearer ${secret}`)).toBe(true);
  });
});
