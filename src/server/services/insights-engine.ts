import crypto from "node:crypto";
import { addMonthsToKey, currentMonthKey, daysBetweenISO, todayISO } from "@/lib/dates";
import { formatBRL, percentOf } from "@/lib/money";
import type { FinanceRepository } from "@/server/storage/interface";
import type { InsightRecord, UserFinancialSnapshot } from "@/server/storage/types";
import { buildCardSummary } from "./credit-card-engine";
import { buildPlanningSummary } from "./planning-service";

export interface GeneratedInsightCandidate {
  kind: InsightRecord["kind"];
  severity: InsightRecord["severity"];
  title: string;
  summary: string;
  fingerprint: string;
  payloadJson: Record<string, unknown>;
}

/**
 * Motor determinístico de insights proativos inspirado no Pierre.
 * Detecta: cobranças duplicadas, assinaturas recorrentes, picos por categoria,
 * orçamentos estourados, faturas fechando/vencendo e peso de parcelas futuras.
 */
export function detectFinancialInsights(
  snapshot: UserFinancialSnapshot,
  refMonth = currentMonthKey(),
  refToday = todayISO(),
): GeneratedInsightCandidate[] {
  const candidates: GeneratedInsightCandidate[] = [];
  const activeTxs = snapshot.transactions.filter(
    (t) => t.status !== "canceled" && t.type === "expense",
  );

  // 1. Possíveis cobranças duplicadas (mesmo estabelecimento + mesmo valor em <= 2 dias)
  const seenPairs = new Set<string>();
  const expensesByKey = new Map<string, typeof activeTxs>();
  for (const tx of activeTxs) {
    if (tx.installmentTotal && tx.installmentTotal > 1) continue;
    const key = `${tx.merchantNormalized}|${tx.amountCents}`;
    const list = expensesByKey.get(key) ?? [];
    list.push(tx);
    expensesByKey.set(key, list);
  }
  for (const [key, list] of expensesByKey.entries()) {
    if (list.length < 2) continue;
    const sorted = [...list].sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
    for (let i = 1; i < sorted.length; i += 1) {
      const prev = sorted[i - 1];
      const curr = sorted[i];
      const diff = Math.abs(daysBetweenISO(prev.occurredAt, curr.occurredAt));
      if (diff <= 2 && !seenPairs.has(key)) {
        seenPairs.add(key);
        candidates.push({
          kind: "duplicate_charge",
          severity: "critical",
          title: `Possível cobrança duplicada: ${curr.description}`,
          summary: `Identificamos 2 lançamentos de ${formatBRL(curr.amountCents)} em um intervalo de ${diff === 0 ? "mesmo dia" : `${diff} dia(s)`}. Vale conferir se foi cobrança em dobro.`,
          fingerprint: `dup:${key}:${curr.occurredAt.slice(0, 7)}`,
          payloadJson: {
            merchant: curr.merchantNormalized,
            amountCents: curr.amountCents,
            dates: [prev.occurredAt, curr.occurredAt],
          },
        });
      }
    }
  }

  // 2. Assinaturas / recorrências detectadas automaticamente em meses distintos
  const byMerchantMonths = new Map<string, { months: Set<string>; sample: (typeof activeTxs)[number] }>();
  for (const tx of activeTxs) {
    if (tx.installmentTotal && tx.installmentTotal > 1) continue;
    const key = `${tx.merchantNormalized}|${tx.amountCents}`;
    const entry = byMerchantMonths.get(key) ?? { months: new Set(), sample: tx };
    entry.months.add(tx.occurredAt.slice(0, 7));
    byMerchantMonths.set(key, entry);
  }
  for (const [key, entry] of byMerchantMonths.entries()) {
    const alreadyTracked = snapshot.recurringItems.some((r) =>
      r.name.toLowerCase().includes(entry.sample.merchantNormalized.split(" ")[0] ?? "__none__"),
    );
    if (entry.months.size >= 2 && !alreadyTracked) {
      candidates.push({
        kind: "forgotten_subscription",
        severity: "info",
        title: `Cobrança recorrente detectada: ${entry.sample.description}`,
        summary: `Este valor (${formatBRL(entry.sample.amountCents)}) apareceu em ${entry.months.size} meses diferentes. Cadastre em Assinaturas ou verifique se ainda utiliza.`,
        fingerprint: `rec:${key}`,
        payloadJson: {
          description: entry.sample.description,
          amountCents: entry.sample.amountCents,
          months: entry.months.size,
        },
      });
    }
  }

  // 3. Orçamentos em alerta (>= 80%) ou excedidos (> 100%)
  const planning = buildPlanningSummary(snapshot, refMonth);
  for (const b of planning.budgets) {
    if (b.status === "exceeded") {
      candidates.push({
        kind: "budget_exceeded",
        severity: "critical",
        title: `Orçamento excedido em ${b.categoryName}`,
        summary: `Você já gastou ${formatBRL(b.spentCents)} de um teto de ${formatBRL(b.limitCents)} (${b.usedPct}%).`,
        fingerprint: `budget-exc:${b.categoryId}:${refMonth}`,
        payloadJson: { categoryId: b.categoryId, spentCents: b.spentCents, limitCents: b.limitCents },
      });
    } else if (b.status === "warning") {
      candidates.push({
        kind: "budget_exceeded",
        severity: "warning",
        title: `${b.categoryName} atingiu ${b.usedPct}% do orçamento`,
        summary: `Restam ${formatBRL(b.remainingCents)} para o restante do mês em ${b.categoryName}.`,
        fingerprint: `budget-warn:${b.categoryId}:${refMonth}`,
        payloadJson: { categoryId: b.categoryId, spentCents: b.spentCents, limitCents: b.limitCents },
      });
    }
  }

  // 4. Pico de gasto por categoria (> 135% da média dos 2 meses anteriores, mínimo R$ 200)
  const prevMonths = [addMonthsToKey(refMonth, -1), addMonthsToKey(refMonth, -2)];
  const catMap = new Map(snapshot.categories.map((c) => [c.id, c]));
  const currentByCat = new Map<string, number>();
  for (const tx of activeTxs) {
    if (tx.competenceDate.slice(0, 7) === refMonth && tx.categoryId) {
      currentByCat.set(tx.categoryId, (currentByCat.get(tx.categoryId) ?? 0) + tx.amountCents);
    }
  }
  for (const [catId, currTotal] of currentByCat.entries()) {
    if (currTotal < 20_000) continue;
    const prevSum = activeTxs
      .filter((t) => t.categoryId === catId && prevMonths.includes(t.competenceDate.slice(0, 7)))
      .reduce((s, t) => s + t.amountCents, 0);
    const prevMonthsWithData = prevMonths.filter((m) =>
      activeTxs.some((t) => t.categoryId === catId && t.competenceDate.slice(0, 7) === m),
    ).length;
    if (prevMonthsWithData === 0) continue;
    const avg = prevSum / prevMonthsWithData;
    if (avg > 0 && currTotal > avg * 1.35) {
      const catName = catMap.get(catId)?.name ?? "Categoria";
      const pctAbove = Math.round(((currTotal - avg) / avg) * 100);
      candidates.push({
        kind: "spending_spike",
        severity: "warning",
        title: `Aumento de ${pctAbove}% em ${catName}`,
        summary: `Neste mês os gastos em ${catName} somam ${formatBRL(currTotal)}, acima da média recente de ${formatBRL(avg)}.`,
        fingerprint: `spike:${catId}:${refMonth}`,
        payloadJson: { categoryId: catId, currentCents: currTotal, avgCents: Math.round(avg) },
      });
    }
  }

  // 5. Faturas de cartão próximas do fechamento ou vencimento e uso elevado de limite
  for (const card of snapshot.creditCards) {
    const summary = buildCardSummary(card, snapshot.invoices, snapshot.transactions, refMonth, refToday);
    if (summary.usagePct >= 75) {
      candidates.push({
        kind: "high_invoice",
        severity: summary.overLimit ? "critical" : "warning",
        title: summary.overLimit
          ? `Cartão ${card.name} acima do limite`
          : `Cartão ${card.name} com ${summary.usagePct}% do limite em uso`,
        summary: `Você está utilizando ${formatBRL(summary.usedCents)} do limite total de ${formatBRL(card.limitCents)}.`,
        fingerprint: `card-limit:${card.id}:${refMonth}`,
        payloadJson: { cardId: card.id, usedCents: summary.usedCents, limitCents: card.limitCents },
      });
    }
    const currInv = summary.currentInvoice;
    if (currInv && currInv.remainingCents > 0) {
      const daysDue = daysBetweenISO(refToday, currInv.dueDate);
      if (daysDue >= 0 && daysDue <= 5) {
        candidates.push({
          kind: "upcoming_bill",
          severity: daysDue <= 2 ? "warning" : "info",
          title: `Fatura ${card.name} vence ${daysDue === 0 ? "hoje" : `em ${daysDue} dia(s)`}`,
          summary: `Valor em aberto de ${formatBRL(currInv.remainingCents)} com vencimento em ${currInv.dueDate.split("-").reverse().join("/")}.`,
          fingerprint: `inv-due:${card.id}:${currInv.referenceMonth}`,
          payloadJson: { cardId: card.id, dueDate: currInv.dueDate, remainingCents: currInv.remainingCents },
        });
      }
    }
  }

  // 6. Peso de parcelas futuras no mês seguinte
  const nextMonth = addMonthsToKey(refMonth, 1);
  const nextMonthInstallmentsCents = activeTxs
    .filter(
      (t) =>
        t.creditCardId &&
        t.installmentTotal &&
        t.installmentTotal > 1 &&
        t.competenceDate.slice(0, 7) === nextMonth,
    )
    .reduce((s, t) => s + t.amountCents, 0);
  const monthlyIncomeCents = snapshot.transactions
    .filter((t) => t.status !== "canceled" && t.type === "income" && t.competenceDate.slice(0, 7) === refMonth)
    .reduce((s, t) => s + t.amountCents, 0);
  if (
    monthlyIncomeCents > 0 &&
    nextMonthInstallmentsCents > 0 &&
    percentOf(nextMonthInstallmentsCents, monthlyIncomeCents) >= 30
  ) {
    const share = percentOf(nextMonthInstallmentsCents, monthlyIncomeCents);
    candidates.push({
      kind: "high_installment_load",
      severity: "warning",
      title: `Parcelas já comprometem ${share}% da renda do próximo mês`,
      summary: `Você já tem ${formatBRL(nextMonthInstallmentsCents)} em compras parceladas caindo nas próximas faturas.`,
      fingerprint: `install-load:${nextMonth}`,
      payloadJson: { nextMonth, nextMonthInstallmentsCents, sharePct: share },
    });
  }

  return candidates;
}

export async function refreshUserInsights(
  repo: FinanceRepository,
  userId: string,
): Promise<InsightRecord[]> {
  const snapshot = await repo.getUserSnapshot(userId);
  const existingByFp = new Map(snapshot.insights.map((i) => [i.fingerprint, i]));
  const candidates = detectFinancialInsights(snapshot);

  for (const c of candidates) {
    const existing = existingByFp.get(c.fingerprint);
    if (existing && (existing.status === "dismissed" || existing.status === "resolved")) {
      continue; // Respeita decisão anterior do usuário
    }
    await repo.saveInsight(userId, {
      id: existing?.id ?? crypto.randomUUID(),
      userId,
      kind: c.kind,
      severity: c.severity,
      title: c.title,
      summary: c.summary,
      payloadJson: c.payloadJson,
      fingerprint: c.fingerprint,
      status: existing?.status ?? "unread",
      createdAt: existing?.createdAt ?? new Date().toISOString(),
    });
  }

  return repo.listInsights(userId);
}
