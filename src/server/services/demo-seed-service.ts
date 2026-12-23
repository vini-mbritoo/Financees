import crypto from "node:crypto";
import { addMonthsToKey, clampDayToMonth, currentMonthKey, todayISO } from "@/lib/dates";
import { normalizeMerchant } from "@/lib/format";
import type { FinanceRepository } from "@/server/storage/interface";
import { createCardPurchase } from "./credit-card-engine";
import { refreshUserInsights } from "./insights-engine";
import { recordDailyInvestmentSnapshot } from "./investments-service";

/**
 * Popula dados fictícios realistas em pt-BR SOMENTE quando o usuário clicar
 * explicitamente em "Carregar dados de exemplo" na tela vazia.
 */
export async function seedDemoDataForUser(repo: FinanceRepository, userId: string) {
  const existingAccounts = await repo.listAccounts(userId);
  if (existingAccounts.length > 0) {
    return { alreadySeeded: true };
  }

  const nowIso = new Date().toISOString();
  const refMonth = currentMonthKey();
  const prevMonth = addMonthsToKey(refMonth, -1);
  const today = todayISO();

  // Contas bancárias
  const nubank = await repo.saveAccount(userId, {
    id: crypto.randomUUID(),
    userId,
    connectionId: null,
    name: "Conta Principal",
    institution: "Nubank",
    type: "checking",
    balanceCents: 642_580,
    currency: "BRL",
    includeInNetWorth: true,
    color: "#34D399",
    externalAccountId: null,
    archivedAt: null,
    createdAt: nowIso,
  });

  const inter = await repo.saveAccount(userId, {
    id: crypto.randomUUID(),
    userId,
    connectionId: null,
    name: "Reserva / Dia a Dia",
    institution: "Banco Inter",
    type: "checking",
    balanceCents: 218_940,
    currency: "BRL",
    includeInNetWorth: true,
    color: "#F59E0B",
    externalAccountId: null,
    archivedAt: null,
    createdAt: nowIso,
  });

  await repo.saveAccount(userId, {
    id: crypto.randomUUID(),
    userId,
    connectionId: null,
    name: "Carteira Dinheiro",
    institution: "Carteira",
    type: "wallet",
    balanceCents: 35_000,
    currency: "BRL",
    includeInNetWorth: true,
    color: "#9BA3B4",
    externalAccountId: null,
    archivedAt: null,
    createdAt: nowIso,
  });

  // Cartões de crédito
  const cardInter = await repo.saveCreditCard(userId, {
    id: crypto.randomUUID(),
    userId,
    connectionId: null,
    name: "Inter Black",
    institution: "Banco Inter",
    brand: "Mastercard",
    last4: "4821",
    limitCents: 800_000,
    closingDay: 20,
    dueDay: 27,
    color: "#F59E0B",
    defaultAccountId: inter.id,
    externalCardId: null,
    archivedAt: null,
    createdAt: nowIso,
  });

  const cardNu = await repo.saveCreditCard(userId, {
    id: crypto.randomUUID(),
    userId,
    connectionId: null,
    name: "Nubank Ultravioleta",
    institution: "Nubank",
    brand: "Mastercard",
    last4: "9034",
    limitCents: 1_200_000,
    closingDay: 10,
    dueDay: 17,
    color: "#34D399",
    defaultAccountId: nubank.id,
    externalCardId: null,
    archivedAt: null,
    createdAt: nowIso,
  });

  // Lançamentos em conta (mês anterior + atual)
  const accountTxs: Array<{
    accountId: string;
    type: "income" | "expense";
    amountCents: number;
    desc: string;
    catId: string;
    date: string;
  }> = [
    { accountId: nubank.id, type: "income", amountCents: 1_150_000, desc: "Salário Mensal", catId: "10000000-0000-4000-8000-000000000001", date: clampDayToMonth(prevMonth, 5) },
    { accountId: nubank.id, type: "expense", amountCents: 245_000, desc: "Aluguel + Condomínio", catId: "10000000-0000-4000-8000-000000000012", date: clampDayToMonth(prevMonth, 8) },
    { accountId: inter.id, type: "expense", amountCents: 68_000, desc: "Supermercado Atacadão", catId: "10000000-0000-4000-8000-000000000011", date: clampDayToMonth(prevMonth, 12) },
    { accountId: nubank.id, type: "expense", amountCents: 4_490, desc: "Spotify Família", catId: "10000000-0000-4000-8000-000000000015", date: clampDayToMonth(prevMonth, 14) },
    { accountId: nubank.id, type: "expense", amountCents: 15_900, desc: "Energia Elétrica Enel", catId: "10000000-0000-4000-8000-000000000012", date: clampDayToMonth(prevMonth, 18) },
    { accountId: nubank.id, type: "income", amountCents: 1_150_000, desc: "Salário Mensal", catId: "10000000-0000-4000-8000-000000000001", date: clampDayToMonth(refMonth, 5) },
    { accountId: inter.id, type: "income", amountCents: 185_000, desc: "Projeto Freelance UX", catId: "10000000-0000-4000-8000-000000000002", date: clampDayToMonth(refMonth, 11) },
    { accountId: nubank.id, type: "expense", amountCents: 245_000, desc: "Aluguel + Condomínio", catId: "10000000-0000-4000-8000-000000000012", date: clampDayToMonth(refMonth, 8) },
    { accountId: nubank.id, type: "expense", amountCents: 17_240, desc: "Energia Elétrica Enel", catId: "10000000-0000-4000-8000-000000000012", date: clampDayToMonth(refMonth, 14) },
    { accountId: inter.id, type: "expense", amountCents: 84_520, desc: "Supermercado Pão de Açúcar", catId: "10000000-0000-4000-8000-000000000011", date: clampDayToMonth(refMonth, 15) },
    { accountId: nubank.id, type: "expense", amountCents: 4_490, desc: "Spotify Família", catId: "10000000-0000-4000-8000-000000000015", date: clampDayToMonth(refMonth, 14) },
    // Possível cobrança duplicada para demonstrar o detector estilo Pierre!
    { accountId: nubank.id, type: "expense", amountCents: 5_590, desc: "StreamingMax Brasil", catId: "10000000-0000-4000-8000-000000000015", date: clampDayToMonth(refMonth, 17) },
    { accountId: nubank.id, type: "expense", amountCents: 5_590, desc: "StreamingMax Brasil", catId: "10000000-0000-4000-8000-000000000015", date: clampDayToMonth(refMonth, 18) },
  ];

  for (const t of accountTxs) {
    await repo.saveTransaction(userId, {
      id: crypto.randomUUID(),
      userId,
      accountId: t.accountId,
      creditCardId: null,
      invoiceId: null,
      categoryId: t.catId,
      type: t.type,
      amountCents: t.amountCents,
      description: t.desc,
      merchantNormalized: normalizeMerchant(t.desc),
      occurredAt: t.date,
      competenceDate: t.date,
      installmentGroupId: null,
      installmentNumber: null,
      installmentTotal: null,
      transferGroupId: null,
      status: "posted",
      source: "manual",
      externalId: null,
      importBatchId: null,
      notes: "Dado de exemplo",
      createdAt: nowIso,
    });
  }

  // Compras nos cartões (incluindo parceladas futuras!)
  await createCardPurchase(repo, userId, {
    cardId: cardInter.id,
    description: "Notebook Trabalho",
    totalAmountCents: 540_000,
    occurredAt: clampDayToMonth(prevMonth, 12),
    categoryId: "10000000-0000-4000-8000-000000000018",
    installments: 10,
  });
  await createCardPurchase(repo, userId, {
    cardId: cardInter.id,
    description: "iFood Jantar",
    totalAmountCents: 14_850,
    occurredAt: clampDayToMonth(refMonth, 9),
    categoryId: "10000000-0000-4000-8000-000000000010",
    installments: 1,
  });
  await createCardPurchase(repo, userId, {
    cardId: cardInter.id,
    description: "Posto Shell",
    totalAmountCents: 26_400,
    occurredAt: clampDayToMonth(refMonth, 12),
    categoryId: "10000000-0000-4000-8000-000000000013",
    installments: 1,
  });
  await createCardPurchase(repo, userId, {
    cardId: cardNu.id,
    description: "Passagens Férias",
    totalAmountCents: 240_000,
    occurredAt: clampDayToMonth(refMonth, 4),
    categoryId: "10000000-0000-4000-8000-000000000016",
    installments: 6,
  });
  await createCardPurchase(repo, userId, {
    cardId: cardNu.id,
    description: "Restaurante Oliva",
    totalAmountCents: 28_900,
    occurredAt: clampDayToMonth(refMonth, 16),
    categoryId: "10000000-0000-4000-8000-000000000010",
    installments: 1,
  });
  await createCardPurchase(repo, userId, {
    cardId: cardNu.id,
    description: "Drogasil Farmácia",
    totalAmountCents: 19_200,
    occurredAt: clampDayToMonth(refMonth, 18),
    categoryId: "10000000-0000-4000-8000-000000000014",
    installments: 1,
  });

  // Investimentos e fundos
  const invCdb = await repo.saveInvestment(userId, {
    id: crypto.randomUUID(),
    userId,
    accountId: nubank.id,
    connectionId: null,
    assetClass: "fixed_income",
    name: "CDB Liquidez Diária 102% CDI",
    ticker: null,
    institution: "Nubank",
    quantity: "1",
    investedCents: 2_500_000,
    currentValueCents: 2_764_000,
    liquidityDays: 0,
    maturityDate: "2028-06-15",
    indexer: "CDI",
    externalInvestmentId: null,
    updatedAt: nowIso,
    createdAt: nowIso,
  });

  await repo.saveInvestment(userId, {
    id: crypto.randomUUID(),
    userId,
    accountId: inter.id,
    connectionId: null,
    assetClass: "fund",
    name: "Fundo Multimercado Macro FIM",
    ticker: null,
    institution: "Banco Inter",
    quantity: "1420.5",
    investedCents: 1_200_000,
    currentValueCents: 1_318_500,
    liquidityDays: 30,
    maturityDate: null,
    indexer: "CDI",
    externalInvestmentId: null,
    updatedAt: nowIso,
    createdAt: nowIso,
  });

  await repo.saveInvestment(userId, {
    id: crypto.randomUUID(),
    userId,
    accountId: inter.id,
    connectionId: null,
    assetClass: "fii",
    name: "Fundo Imobiliário Tijolo HGLG11",
    ticker: "HGLG11",
    institution: "Banco Inter",
    quantity: "45",
    investedCents: 715_000,
    currentValueCents: 748_200,
    liquidityDays: 2,
    maturityDate: null,
    indexer: "VAR",
    externalInvestmentId: null,
    updatedAt: nowIso,
    createdAt: nowIso,
  });

  await repo.saveInvestment(userId, {
    id: crypto.randomUUID(),
    userId,
    accountId: inter.id,
    connectionId: null,
    assetClass: "etf",
    name: "IVVB11 S&P 500 BRL",
    ticker: "IVVB11",
    institution: "Banco Inter",
    quantity: "18",
    investedCents: 540_000,
    currentValueCents: 632_400,
    liquidityDays: 2,
    maturityDate: null,
    indexer: "VAR",
    externalInvestmentId: null,
    updatedAt: nowIso,
    createdAt: nowIso,
  });

  await recordDailyInvestmentSnapshot(repo, userId);

  // Orçamentos
  await repo.saveBudget(userId, {
    id: crypto.randomUUID(),
    userId,
    categoryId: "10000000-0000-4000-8000-000000000011",
    referenceMonth: refMonth,
    limitCents: 100_000,
    alertThresholdPct: 80,
    createdAt: nowIso,
  });
  await repo.saveBudget(userId, {
    id: crypto.randomUUID(),
    userId,
    categoryId: "10000000-0000-4000-8000-000000000010",
    referenceMonth: refMonth,
    limitCents: 60_000,
    alertThresholdPct: 80,
    createdAt: nowIso,
  });
  await repo.saveBudget(userId, {
    id: crypto.randomUUID(),
    userId,
    categoryId: "10000000-0000-4000-8000-000000000015",
    referenceMonth: refMonth,
    limitCents: 15_000,
    alertThresholdPct: 80,
    createdAt: nowIso,
  });

  // Metas
  await repo.saveGoal(userId, {
    id: crypto.randomUUID(),
    userId,
    name: "Reserva de Emergência (6 meses)",
    kind: "emergency_fund",
    targetCents: 3_600_000,
    currentCents: 2_764_000,
    targetDate: `${Number(refMonth.slice(0, 4)) + 1}-06-30`,
    linkedInvestmentIds: [invCdb.id],
    createdAt: nowIso,
  });
  await repo.saveGoal(userId, {
    id: crypto.randomUUID(),
    userId,
    name: "Viagem Internacional 2027",
    kind: "purchase",
    targetCents: 1_500_000,
    currentCents: 520_000,
    targetDate: `${Number(refMonth.slice(0, 4)) + 1}-12-01`,
    linkedInvestmentIds: [],
    createdAt: nowIso,
  });

  // Assinaturas e contas fixas
  const recurringDefs = [
    { name: "Aluguel + Condomínio", amount: 245_000, day: 8, isSub: false, catId: "10000000-0000-4000-8000-000000000012" },
    { name: "Energia Elétrica", amount: 17_000, day: 14, isSub: false, catId: "10000000-0000-4000-8000-000000000012" },
    { name: "Internet Fibra 600MB", amount: 11_990, day: 20, isSub: false, catId: "10000000-0000-4000-8000-000000000012" },
    { name: "Spotify Família", amount: 4_490, day: 14, isSub: true, catId: "10000000-0000-4000-8000-000000000015" },
    { name: "Academia Smart Fit", amount: 13_990, day: 5, isSub: true, catId: "10000000-0000-4000-8000-000000000014" },
  ];
  for (const r of recurringDefs) {
    await repo.saveRecurringItem(userId, {
      id: crypto.randomUUID(),
      userId,
      name: r.name,
      categoryId: r.catId,
      accountId: nubank.id,
      creditCardId: null,
      expectedAmountCents: r.amount,
      frequency: "monthly",
      dueDay: r.day,
      detectedAutomatically: false,
      isSubscription: r.isSub,
      active: true,
      createdAt: nowIso,
    });
  }

  // Conexão demonstrativa manual
  await repo.saveConnection(userId, {
    id: crypto.randomUUID(),
    userId,
    provider: "manual",
    institutionName: "Dados de Exemplo (Local)",
    externalItemId: null,
    status: "active",
    consentExpiresAt: null,
    lastSyncedAt: today,
    createdAt: nowIso,
  });

  await refreshUserInsights(repo, userId);

  return { alreadySeeded: false };
}
