import { detectBankBrand } from "@/lib/bank-brands";
import { addMonthsToKey, currentMonthKey } from "@/lib/dates";
import { percentOf } from "@/lib/money";
import type { UserFinancialSnapshot } from "@/server/storage/types";
import { buildCardSummary } from "./credit-card-engine";

export interface BankWalletDTO {
  id: string;
  title: string;
  connectionId: string | null;
  externalItemId: string | null;
  provider: string | null;
  lastSyncedAt: string | null;
  brandKey: string;
  totalAccountBalanceCents: number;
  investmentsCount: number;
  investmentsTotalCents: number;
  accounts: Array<{ id: string; name: string; type: string; balanceCents: number }>;
  cards: Array<{
    id: string;
    name: string;
    last4: string;
    limitCents: number;
    usedCents: number;
    availableCents: number;
    currentInvoiceCents: number;
    usagePct: number;
  }>;
}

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
  bankWallets: BankWalletDTO[];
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

  const openInvoicesCents = totalCardUsedCents;

  const netWorthCents = liquidAccountsCents + investmentsCurrentCents - openInvoicesCents;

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

  const isGenericName = (name: string | null | undefined) => {
    if (!name) return true;
    const t = name.trim();
    return t.length === 0 || t === "MeuPluggy" || t === "Instituição Open Finance";
  };

  const connMap = new Map(snapshot.connections.map((c) => [c.id, c]));
  const walletBuckets = new Map<
    string,
    {
      id: string;
      connectionId: string | null;
      accounts: UserFinancialSnapshot["accounts"];
      cards: ReturnType<typeof buildCardSummary>[];
      investments: UserFinancialSnapshot["investments"];
    }
  >();

  const getBucket = (connectionId: string | null, fallbackInstitution: string) => {
    const key = connectionId
      ? `conn:${connectionId}`
      : `inst:${fallbackInstitution.trim().toLowerCase() || "manual"}`;
    let bucket = walletBuckets.get(key);
    if (!bucket) {
      bucket = {
        id: key,
        connectionId,
        accounts: [],
        cards: [],
        investments: [],
      };
      walletBuckets.set(key, bucket);
    }
    return bucket;
  };

  for (const acc of snapshot.accounts) {
    getBucket(acc.connectionId, acc.institution).accounts.push(acc);
  }
  for (const cs of cardsSummary) {
    getBucket(cs.card.connectionId, cs.card.institution).cards.push(cs);
  }
  for (const inv of snapshot.investments) {
    getBucket(inv.connectionId, inv.institution).investments.push(inv);
  }

  const bankWallets: BankWalletDTO[] = Array.from(walletBuckets.values())
    .map((bucket) => {
      const conn = bucket.connectionId ? connMap.get(bucket.connectionId) ?? null : null;
      const hints = [
        conn && !isGenericName(conn.institutionName) ? conn.institutionName : null,
        ...bucket.accounts.map((a) => a.institution),
        ...bucket.accounts.map((a) => a.name),
        ...bucket.cards.map((c) => c.card.institution),
        ...bucket.cards.map((c) => c.card.name),
        ...bucket.investments.map((i) => i.institution),
      ];
      const brand = detectBankBrand(...hints);
      const rawTitle =
        conn && !isGenericName(conn.institutionName)
          ? conn.institutionName
          : brand.isKnown
            ? brand.label
            : bucket.accounts.find((a) => !isGenericName(a.institution))?.institution ??
              bucket.cards.find((c) => !isGenericName(c.card.institution))?.card.institution ??
              bucket.accounts[0]?.name ??
              bucket.cards[0]?.card.name ??
              conn?.institutionName ??
              "Carteira";

      return {
        id: bucket.id,
        title: rawTitle,
        connectionId: conn?.id ?? null,
        externalItemId: conn?.externalItemId ?? null,
        provider: conn?.provider ?? null,
        lastSyncedAt: conn?.lastSyncedAt ?? null,
        brandKey: brand.key,
        totalAccountBalanceCents: bucket.accounts.reduce((s, a) => s + a.balanceCents, 0),
        investmentsCount: bucket.investments.length,
        investmentsTotalCents: bucket.investments.reduce((s, i) => s + i.currentValueCents, 0),
        accounts: bucket.accounts.map((a) => ({
          id: a.id,
          name: a.name,
          type: a.type,
          balanceCents: a.balanceCents,
        })),
        cards: bucket.cards.map((cs) => ({
          id: cs.card.id,
          name: cs.card.name,
          last4: cs.card.last4,
          limitCents: cs.card.limitCents,
          usedCents: cs.usedCents,
          availableCents: cs.availableCents,
          currentInvoiceCents: cs.currentInvoice?.remainingCents ?? 0,
          usagePct: cs.usagePct,
        })),
      };
    })
    .sort((a, b) => {
      const aConn = a.connectionId ? 0 : 1;
      const bConn = b.connectionId ? 0 : 1;
      if (aConn !== bConn) return aConn - bConn;
      const aWeight =
        Math.abs(a.totalAccountBalanceCents) +
        a.investmentsTotalCents +
        a.cards.reduce((s, c) => s + c.usedCents, 0);
      const bWeight =
        Math.abs(b.totalAccountBalanceCents) +
        b.investmentsTotalCents +
        b.cards.reduce((s, c) => s + c.usedCents, 0);
      return bWeight - aWeight;
    });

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
    bankWallets,
    recentTransactions: postedTxs.slice(0, 8),
    unreadInsights: unreadInsights.slice(0, 6),
    upcomingRecurringCents,
    hasAnyData,
  };
}
