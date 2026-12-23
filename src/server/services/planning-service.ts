import { addMonthsToKey, currentMonthKey } from "@/lib/dates";
import { percentOf } from "@/lib/money";
import type { UserFinancialSnapshot } from "@/server/storage/types";

export interface BudgetStatusDTO {
  id: string;
  categoryId: string;
  categoryName: string;
  categoryColor: string;
  referenceMonth: string;
  limitCents: number;
  spentCents: number;
  remainingCents: number;
  usedPct: number;
  alertThresholdPct: number;
  status: "ok" | "warning" | "exceeded";
}

export function buildPlanningSummary(
  snapshot: UserFinancialSnapshot,
  refMonth = currentMonthKey(),
) {
  const catMap = new Map(snapshot.categories.map((c) => [c.id, c]));
  const monthExpenses = snapshot.transactions.filter(
    (t) =>
      t.status !== "canceled" &&
      t.type === "expense" &&
      t.competenceDate.slice(0, 7) === refMonth,
  );

  const budgets: BudgetStatusDTO[] = snapshot.budgets
    .filter((b) => b.referenceMonth === refMonth)
    .map((b) => {
      const cat = catMap.get(b.categoryId);
      const spentCents = monthExpenses
        .filter((t) => t.categoryId === b.categoryId)
        .reduce((s, t) => s + t.amountCents, 0);
      const usedPct = percentOf(spentCents, b.limitCents);
      const status: BudgetStatusDTO["status"] =
        spentCents > b.limitCents
          ? "exceeded"
          : usedPct >= b.alertThresholdPct
            ? "warning"
            : "ok";
      return {
        id: b.id,
        categoryId: b.categoryId,
        categoryName: cat?.name ?? "Categoria",
        categoryColor: cat?.color ?? "#9BA3B4",
        referenceMonth: b.referenceMonth,
        limitCents: b.limitCents,
        spentCents,
        remainingCents: b.limitCents - spentCents,
        usedPct,
        alertThresholdPct: b.alertThresholdPct,
        status,
      };
    })
    .sort((a, b) => b.usedPct - a.usedPct);

  // Média mensal de despesas dos últimos 3 meses (para cálculo da Reserva de Emergência)
  const last3Months = [0, -1, -2].map((o) => addMonthsToKey(refMonth, o));
  const totalsByMonth = last3Months
    .map((m) =>
      snapshot.transactions
        .filter(
          (t) =>
            t.status !== "canceled" &&
            t.type === "expense" &&
            t.competenceDate.slice(0, 7) === m,
        )
        .reduce((s, t) => s + t.amountCents, 0),
    )
    .filter((v) => v > 0);
  const avgMonthlyExpenseCents =
    totalsByMonth.length > 0
      ? Math.round(totalsByMonth.reduce((a, b) => a + b, 0) / totalsByMonth.length)
      : 0;
  const recommendedEmergencyFundCents = avgMonthlyExpenseCents * 6;
  const highLiquidityTotalCents =
    snapshot.investments
      .filter((i) => i.liquidityDays <= 1)
      .reduce((s, i) => s + i.currentValueCents, 0) +
    snapshot.accounts
      .filter((a) => a.includeInNetWorth && a.balanceCents > 0)
      .reduce((s, a) => s + a.balanceCents, 0);

  const goals = snapshot.goals.map((g) => {
    const linkedValue =
      g.linkedInvestmentIds.length > 0
        ? snapshot.investments
            .filter((i) => g.linkedInvestmentIds.includes(i.id))
            .reduce((s, i) => s + i.currentValueCents, 0)
        : g.currentCents;
    return {
      ...g,
      effectiveCurrentCents: linkedValue,
      progressPct: Math.min(100, percentOf(linkedValue, g.targetCents)),
    };
  });

  const recurring = [...snapshot.recurringItems].sort((a, b) => a.dueDay - b.dueDay);
  const monthlyRecurringTotalCents = recurring
    .filter((r) => r.active)
    .reduce((sum, r) => {
      if (r.frequency === "weekly") return sum + r.expectedAmountCents * 4;
      if (r.frequency === "yearly") return sum + Math.round(r.expectedAmountCents / 12);
      return sum + r.expectedAmountCents;
    }, 0);

  return {
    referenceMonth: refMonth,
    budgets,
    goals,
    recurring,
    monthlyRecurringTotalCents,
    avgMonthlyExpenseCents,
    recommendedEmergencyFundCents,
    highLiquidityTotalCents,
    emergencyCoverageMonths:
      avgMonthlyExpenseCents > 0
        ? Math.round((highLiquidityTotalCents / avgMonthlyExpenseCents) * 10) / 10
        : 0,
  };
}
