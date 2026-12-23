import { describe, expect, it } from "vitest";
import {
  formatBRL,
  parseBRLToCents,
  percentOf,
  splitInstallments,
} from "@/lib/money";

describe("money utilities (integer cents)", () => {
  it("parses Brazilian and US formats accurately", () => {
    expect(parseBRLToCents("1.234,56")).toBe(123456);
    expect(parseBRLToCents("-R$ 42,90")).toBe(-4290);
    expect(parseBRLToCents("1234.56")).toBe(123456);
    expect(parseBRLToCents("1,234.56")).toBe(123456);
    expect(parseBRLToCents("49,9")).toBe(4990);
    expect(parseBRLToCents("")).toBeNull();
  });

  it("formats BRL with sign when requested", () => {
    expect(formatBRL(123456).replace(/\u00a0/g, " ")).toBe("R$ 1.234,56");
    expect(formatBRL(-5000).replace(/\u00a0/g, " ")).toBe("-R$ 50,00");
    expect(formatBRL(2500, { signed: true }).replace(/\u00a0/g, " ")).toBe("+R$ 25,00");
  });

  it("splits installments preserving exact sum", () => {
    const parts = splitInstallments(10000, 3);
    expect(parts).toEqual([3334, 3333, 3333]);
    expect(parts.reduce((a, b) => a + b, 0)).toBe(10000);
  });

  it("computes percentages safely", () => {
    expect(percentOf(250, 1000)).toBe(25);
    expect(percentOf(100, 0)).toBe(0);
  });
});
