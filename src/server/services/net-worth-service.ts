import { addMonthsToKey, currentMonthKey } from "@/lib/dates";
import { percentOf } from "@/lib/money";
import type { UserFinancialSnapshot } from "@/server/storage/types";
import { buildCardSummary } from "./credit-card-engine";

export interface CategoryBreakdownItem {
  categoryId: string;
  categoryName: string;
  color: string;
  totalCents: number;
  sharePct: number;
  count: number;
}

export interface NetWorthDashboardDTO {
  referenceMonth: string;
  liquidAccountsCents: number;
  excludedAccountsCents: number;
  investmentsCurrentCents: number;
  investmentsInvestedCents: number;
  investmentsReturnCents: number;
  investmentsReturnPct: number;
  openInvoicesCents: number;
  totalCardLimitCents: number;
  totalCardUsedCents: number;
  netWorthCents: number;
  monthlyIncomeCents: number;
  monthlyExpenseCents: number;
  monthlyBalanceCents: number;
  savingsRatePct: number;
  prevMonthExpenseCents: number;
  expenseDeltaPct: number;
  topCategories: CategoryBreakdownItem[];
  monthlySeries: Array<{
    month: string;
    incomeCents: number;
    expenseCents: number;
  }>;
  cardsSummary: ReturnType<typeof buildCardSummary>[];
  recentTransactions: UserFinancialSnapshot["transactions"];
  unreadInsights: UserFinancialSnapshot["insights"];
  upcomingRecurringCents: number;
  hasAnyData: boolean;
}

export function computeNetWorthDashboard(
  snapshot: UserFinancialSnapshot,
  refMonth = currentMonthKey(),
): NetWorthDashboardDTO {
  const liquidAccountsCents = snapshot.accounts
    .filter((a) => a.includeInNetWorth)
    .reduce((sum, a) => sum + a.balanceCents, 0);

  const excludedAccountsCents = snapshot.accounts
    .filter((a) => !a.includeInNetWorth)
    .reduce((sum, a) => sum + a.balanceCents, 0);

  const investmentsCurrentCents = snapshot.investments.reduce(
    (sum, i) => sum + i.currentValueCents,
    0,
  );
  const investmentsInvestedCents = snapshot.investments.reduce(
    (sum, i) => sum + i.investedCents,
    0,
  );
  const investmentsReturnCents = investmentsCurrentCents - investmentsInvestedCents;
  const investmentsReturnPct =
    investmentsInvestedCents > 0
      ? Math.round((investmentsReturnCents / investmentsInvestedCents) * 1000) / 10
      : 0;

  const cardsSummary = snapshot.creditCards.map((card) =>
    buildCardSummary(card, snapshot.invoices, snapshot.transactions, refMonth),
  );

  const totalCardLimitCents = snapshot.creditCards.reduce((sum, c) => sum + c.limitCents, 0);
  const totalCardUsedCents = cardsSummary.reduce((sum, s) => sum + s.usedCents, 0);

  // Fatura em aberto (mês corrente + vencidas não pagas)
  const openInvoicesCents = snapshot.invoices
    .filter((inv) => inv.status !== "paid" && inv.referenceMonth <= refMonth)
    .reduce((sum, inv) => sum + Math.max(0, inv.totalCents - inv.paidCents), 0);

  const netWorthCents = liquidAccountsCents + investmentsCurrentCents - openInvoicesCents;

  // Fluxo mensal (por data de competência, excluindo transferências e pagamento de fatura)
  const postedTxs = snapshot.transactions.filter((t) => t.status !== "canceled");
  const monthTxs = postedTxs.filter((t) => t.competenceDate.slice(0, 7) === refMonth);
  const prevMonth = addMonthsToKey(refMonth, -1);
  const prevMonthTxs = postedTxs.filter((t) => t.competenceDate.slice(0, 7) === prevMonth);

  const monthlyIncomeCents = monthTxs
    .filter((t) => t.type === "income")
    .reduce((sum, t) => sum + t.amountCents, 0);
  const monthlyExpenseCents = monthTxs
    .filter((t) => t.type === "expense")
    .reduce((sum, t) => sum + t.amountCents, 0);
  const monthlyBalanceCents = monthlyIncomeCents - monthlyExpenseCents;
  const savingsRatePct =
    monthlyIncomeCents > 0 ? Math.round((monthlyBalanceCents / monthlyIncomeCents) * 1000) / 10 : 0;

  const prevMonthExpenseCents = prevMonthTxs
    .filter((t) => t.type === "expense")
    .reduce((sum, t) => sum + t.amountCents, 0);
  const expenseDeltaPct =
    prevMonthExpenseCents > 0
      ? Math.round(((monthlyExpenseCents - prevMonthExpenseCents) / prevMonthExpenseCents) * 1000) / 10
      : 0;

  // Breakdown por categoria
  const catMap = new Map(snapshot.categories.map((c) => [c.id, c]));
  const catTotals = new Map<string, { totalCents: number; count: number }>();
  for (const tx of monthTxs) {
    if (tx.type !== "expense") continue;
    const key = tx.categoryId ?? "uncategorized";
    const prev = catTotals.get(key) ?? { totalCents: 0, count: 0 };
    catTotals.set(key, {
      totalCents: prev.totalCents + tx.amountCents,
      count: prev.count + 1,
    });
  }

  const topCategories: CategoryBreakdownItem[] = Array.from(catTotals.entries())
    .map(([categoryId, stats]) => {
      const cat = catMap.get(categoryId);
      return {
        categoryId,
        categoryName: cat?.name ?? "Outros",
        color: cat?.color ?? "#9BA3B4",
        totalCents: stats.totalCents,
        sharePct: percentOf(stats.totalCents, monthlyExpenseCents),
        count: stats.count,
      };
    })
    .sort((a, b) => b.totalCents - a.totalCents);

  // Série dos últimos 6 meses
  const monthlySeries = [-5, -4, -3, -2, -1, 0].map((offset) => {
    const m = addMonthsToKey(refMonth, offset);
    const items = postedTxs.filter((t) => t.competenceDate.slice(0, 7) === m);
    return {
      month: m,
      incomeCents: items
        .filter((t) => t.type === "income")
        .reduce((s, t) => s + t.amountCents, 0),
      expenseCents: items
        .filter((t) => t.type === "expense")
        .reduce((s, t) => s + t.amountCents, 0),
    };
  });

  const unreadInsights = snapshot.insights.filter(
    (i) => i.status === "unread" || i.status === "read",
  );

  const upcomingRecurringCents = snapshot.recurringItems
    .filter((r) => r.active && r.frequency === "monthly")
    .reduce((sum, r) => sum + r.expectedAmountCents, 0);

  const hasAnyData =
    snapshot.accounts.length > 0 ||
    snapshot.creditCards.length > 0 ||
    snapshot.investments.length > 0 ||
    snapshot.transactions.length > 0;

  return {
    referenceMonth: refMonth,
    liquidAccountsCents,
    excludedAccountsCents,
    investmentsCurrentCents,
    investmentsInvestedCents,
    investmentsReturnCents,
    investmentsReturnPct,
    openInvoicesCents,
    totalCardLimitCents,
    totalCardUsedCents,
    netWorthCents,
    monthlyIncomeCents,
    monthlyExpenseCents,
    monthlyBalanceCents,
    savingsRatePct,
    prevMonthExpenseCents,
    expenseDeltaPct,
    topCategories,
    monthlySeries,
    cardsSummary,
    recentTransactions: postedTxs.slice(0, 8),
    unreadInsights: unreadInsights.slice(0, 6),
    upcomingRecurringCents,
    hasAnyData,
  };
}
