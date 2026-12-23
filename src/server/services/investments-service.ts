import crypto from "node:crypto";
import { todayISO } from "@/lib/dates";
import { ASSET_CLASS_LABELS } from "@/lib/format";
import { percentOf } from "@/lib/money";
import type { FinanceRepository } from "@/server/storage/interface";
import type { InvestmentRecord } from "@/server/storage/types";

const CLASS_COLORS: Record<string, string> = {
  fixed_income: "#34D399",
  fund: "#D4B475",
  stock: "#60A5FA",
  fii: "#38BDF8",
  etf: "#818CF8",
  crypto: "#F59E0B",
  pension: "#2DD4BF",
  other: "#9BA3B4",
};

export interface InvestmentsSummaryDTO {
  totalInvestedCents: number;
  totalCurrentCents: number;
  totalReturnCents: number;
  totalReturnPct: number;
  highLiquidityCents: number; // D+0 / D+1
  allocation: Array<{
    assetClass: string;
    label: string;
    color: string;
    valueCents: number;
    investedCents: number;
    sharePct: number;
    returnPct: number;
  }>;
  items: InvestmentRecord[];
}

export function summarizeInvestments(items: InvestmentRecord[]): InvestmentsSummaryDTO {
  const totalInvestedCents = items.reduce((s, i) => s + i.investedCents, 0);
  const totalCurrentCents = items.reduce((s, i) => s + i.currentValueCents, 0);
  const totalReturnCents = totalCurrentCents - totalInvestedCents;
  const totalReturnPct =
    totalInvestedCents > 0
      ? Math.round((totalReturnCents / totalInvestedCents) * 1000) / 10
      : 0;
  const highLiquidityCents = items
    .filter((i) => i.liquidityDays <= 1)
    .reduce((s, i) => s + i.currentValueCents, 0);

  const grouped = new Map<string, { valueCents: number; investedCents: number }>();
  for (const item of items) {
    const prev = grouped.get(item.assetClass) ?? { valueCents: 0, investedCents: 0 };
    grouped.set(item.assetClass, {
      valueCents: prev.valueCents + item.currentValueCents,
      investedCents: prev.investedCents + item.investedCents,
    });
  }

  const allocation = Array.from(grouped.entries())
    .map(([assetClass, vals]) => ({
      assetClass,
      label: ASSET_CLASS_LABELS[assetClass] ?? assetClass,
      color: CLASS_COLORS[assetClass] ?? "#9BA3B4",
      valueCents: vals.valueCents,
      investedCents: vals.investedCents,
      sharePct: percentOf(vals.valueCents, totalCurrentCents),
      returnPct:
        vals.investedCents > 0
          ? Math.round(((vals.valueCents - vals.investedCents) / vals.investedCents) * 1000) / 10
          : 0,
    }))
    .sort((a, b) => b.valueCents - a.valueCents);

  return {
    totalInvestedCents,
    totalCurrentCents,
    totalReturnCents,
    totalReturnPct,
    highLiquidityCents,
    allocation,
    items: [...items].sort((a, b) => b.currentValueCents - a.currentValueCents),
  };
}

export async function recordDailyInvestmentSnapshot(
  repo: FinanceRepository,
  userId: string,
): Promise<void> {
  const items = await repo.listInvestments(userId);
  const summary = summarizeInvestments(items);
  const byClassJson: Record<string, number> = {};
  for (const row of summary.allocation) {
    byClassJson[row.assetClass] = row.valueCents;
  }
  await repo.saveInvestmentSnapshot(userId, {
    id: crypto.randomUUID(),
    userId,
    snapshotDate: todayISO(),
    totalInvestedCents: summary.totalInvestedCents,
    totalCurrentCents: summary.totalCurrentCents,
    byClassJson,
    createdAt: new Date().toISOString(),
  });
}
