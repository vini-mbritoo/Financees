import { and, desc, eq, isNull, or } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "@/db/schema";
import type { FinanceRepository } from "./interface";
import type {
  AccountRecord,
  AuditLogRecord,
  BankConnectionRecord,
  BudgetRecord,
  CardInvoiceRecord,
  CategoryRecord,
  ChatMessageRecord,
  ChatSessionRecord,
  CreditCardRecord,
  GoalRecord,
  ImportBatchRecord,
  InsightRecord,
  InvestmentRecord,
  InvestmentSnapshotRecord,
  LocalAuthUser,
  ProfileRecord,
  RecurringItemRecord,
  RichCard,
  TransactionRecord,
  UserFinancialSnapshot,
} from "./types";

function toIso(d: Date | string | null | undefined): string | null {
  if (!d) return null;
  return d instanceof Date ? d.toISOString() : d;
}

export class PostgresDrizzleRepository implements FinanceRepository {
  private readonly db;

  constructor(databaseUrl: string) {
    const client = postgres(databaseUrl, { prepare: false, max: 5 });
    this.db = drizzle(client, { schema });
  }

  async getProfile(userId: string): Promise<ProfileRecord | null> {
    const rows = await this.db
      .select()
      .from(schema.profiles)
      .where(eq(schema.profiles.id, userId))
      .limit(1);
    const r = rows[0];
    if (!r) return null;
    return {
      id: r.id,
      email: r.email,
      fullName: r.fullName,
      currency: r.currency,
      privacyConsentAt: toIso(r.privacyConsentAt),
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    };
  }

  async upsertProfile(profile: ProfileRecord): Promise<ProfileRecord> {
    await this.db
      .insert(schema.profiles)
      .values({
        id: profile.id,
        email: profile.email,
        fullName: profile.fullName,
        currency: profile.currency,
        privacyConsentAt: profile.privacyConsentAt ? new Date(profile.privacyConsentAt) : null,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: schema.profiles.id,
        set: {
          email: profile.email,
          fullName: profile.fullName,
          currency: profile.currency,
          privacyConsentAt: profile.privacyConsentAt ? new Date(profile.privacyConsentAt) : null,
          updatedAt: new Date(),
        },
      });
    return profile;
  }

  async getLocalUserByEmail(): Promise<LocalAuthUser | null> {
    return null;
  }
  async getLocalUserById(): Promise<LocalAuthUser | null> {
    return null;
  }
  async createLocalUser(): Promise<LocalAuthUser> {
    throw new Error("Modo PostgreSQL utiliza Supabase Auth.");
  }

  async deleteUserCompletely(userId: string): Promise<void> {
    await this.db.delete(schema.profiles).where(eq(schema.profiles.id, userId));
  }

  async getUserSnapshot(userId: string): Promise<UserFinancialSnapshot> {
    const [
      profile,
      connections,
      accounts,
      creditCards,
      invoices,
      categories,
      transactions,
      recurringItems,
      investments,
      investmentSnapshots,
      budgets,
      goals,
      insights,
      importBatches,
      chatSessions,
    ] = await Promise.all([
      this.getProfile(userId),
      this.listConnections(userId),
      this.listAccounts(userId),
      this.listCreditCards(userId),
      this.listInvoices(userId),
      this.listCategories(userId),
      this.listTransactions(userId),
      this.listRecurringItems(userId),
      this.listInvestments(userId),
      this.listInvestmentSnapshots(userId),
      this.listBudgets(userId),
      this.listGoals(userId),
      this.listInsights(userId),
      this.listImportBatches(userId),
      this.listChatSessions(userId),
    ]);

    const messagesNested = await Promise.all(
      chatSessions.map((s) => this.listChatMessages(userId, s.id)),
    );

    return {
      profile,
      connections,
      accounts,
      creditCards,
      invoices,
      categories,
      transactions,
      recurringItems,
      investments,
      investmentSnapshots,
      budgets,
      goals,
      insights,
      importBatches,
      chatSessions,
      chatMessages: messagesNested.flat(),
    };
  }

  async listAccounts(userId: string): Promise<AccountRecord[]> {
    const rows = await this.db
      .select()
      .from(schema.accounts)
      .where(and(eq(schema.accounts.userId, userId), isNull(schema.accounts.archivedAt)));
    return rows.map((r) => ({
      id: r.id,
      userId: r.userId,
      connectionId: r.connectionId,
      name: r.name,
      institution: r.institution,
      type: r.type as AccountRecord["type"],
      balanceCents: Number(r.balanceCents),
      currency: r.currency,
      includeInNetWorth: r.includeInNetWorth,
      color: r.color,
      externalAccountId: r.externalAccountId,
      archivedAt: toIso(r.archivedAt),
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async getAccount(userId: string, accountId: string): Promise<AccountRecord | null> {
    const rows = await this.db
      .select()
      .from(schema.accounts)
      .where(and(eq(schema.accounts.userId, userId), eq(schema.accounts.id, accountId)))
      .limit(1);
    const r = rows[0];
    if (!r) return null;
    return {
      id: r.id,
      userId: r.userId,
      connectionId: r.connectionId,
      name: r.name,
      institution: r.institution,
      type: r.type as AccountRecord["type"],
      balanceCents: Number(r.balanceCents),
      currency: r.currency,
      includeInNetWorth: r.includeInNetWorth,
      color: r.color,
      externalAccountId: r.externalAccountId,
      archivedAt: toIso(r.archivedAt),
      createdAt: r.createdAt.toISOString(),
    };
  }

  async saveAccount(userId: string, account: AccountRecord): Promise<AccountRecord> {
    if (account.userId !== userId) throw new Error("FORBIDDEN");
    await this.db
      .insert(schema.accounts)
      .values({
        id: account.id,
        userId,
        connectionId: account.connectionId,
        name: account.name,
        institution: account.institution,
        type: account.type,
        balanceCents: account.balanceCents,
        currency: account.currency,
        includeInNetWorth: account.includeInNetWorth,
        color: account.color,
        externalAccountId: account.externalAccountId,
        archivedAt: account.archivedAt ? new Date(account.archivedAt) : null,
      })
      .onConflictDoUpdate({
        target: schema.accounts.id,
        set: {
          name: account.name,
          institution: account.institution,
          type: account.type,
          balanceCents: account.balanceCents,
          includeInNetWorth: account.includeInNetWorth,
          color: account.color,
          archivedAt: account.archivedAt ? new Date(account.archivedAt) : null,
        },
      });
    return account;
  }

  async deleteAccount(userId: string, accountId: string): Promise<boolean> {
    const res = await this.db
      .delete(schema.accounts)
      .where(and(eq(schema.accounts.userId, userId), eq(schema.accounts.id, accountId)))
      .returning({ id: schema.accounts.id });
    return res.length > 0;
  }

  async listConnections(userId: string): Promise<BankConnectionRecord[]> {
    const rows = await this.db
      .select()
      .from(schema.bankConnections)
      .where(eq(schema.bankConnections.userId, userId));
    return rows.map((r) => ({
      id: r.id,
      userId: r.userId,
      provider: r.provider as BankConnectionRecord["provider"],
      institutionName: r.institutionName,
      externalItemId: r.externalItemId,
      status: r.status as BankConnectionRecord["status"],
      consentExpiresAt: toIso(r.consentExpiresAt),
      lastSyncedAt: toIso(r.lastSyncedAt),
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async findConnectionByExternalItemId(
    provider: string,
    externalItemId: string,
  ): Promise<BankConnectionRecord | null> {
    const rows = await this.db
      .select()
      .from(schema.bankConnections)
      .where(
        and(
          eq(schema.bankConnections.provider, provider),
          eq(schema.bankConnections.externalItemId, externalItemId),
        ),
      )
      .limit(1);
    const r = rows[0];
    if (!r) return null;
    return {
      id: r.id,
      userId: r.userId,
      provider: r.provider as BankConnectionRecord["provider"],
      institutionName: r.institutionName,
      externalItemId: r.externalItemId,
      status: r.status as BankConnectionRecord["status"],
      consentExpiresAt: toIso(r.consentExpiresAt),
      lastSyncedAt: toIso(r.lastSyncedAt),
      createdAt: r.createdAt.toISOString(),
    };
  }

  async saveConnection(userId: string, c: BankConnectionRecord): Promise<BankConnectionRecord> {
    if (c.userId !== userId) throw new Error("FORBIDDEN");
    await this.db
      .insert(schema.bankConnections)
      .values({
        id: c.id,
        userId,
        provider: c.provider,
        institutionName: c.institutionName,
        externalItemId: c.externalItemId,
        status: c.status,
        consentExpiresAt: c.consentExpiresAt ? new Date(c.consentExpiresAt) : null,
        lastSyncedAt: c.lastSyncedAt ? new Date(c.lastSyncedAt) : null,
      })
      .onConflictDoUpdate({
        target: schema.bankConnections.id,
        set: {
          institutionName: c.institutionName,
          status: c.status,
          consentExpiresAt: c.consentExpiresAt ? new Date(c.consentExpiresAt) : null,
          lastSyncedAt: c.lastSyncedAt ? new Date(c.lastSyncedAt) : null,
        },
      });
    return c;
  }

  async deleteConnection(userId: string, id: string): Promise<boolean> {
    const res = await this.db
      .delete(schema.bankConnections)
      .where(and(eq(schema.bankConnections.userId, userId), eq(schema.bankConnections.id, id)))
      .returning({ id: schema.bankConnections.id });
    return res.length > 0;
  }

  async listCreditCards(userId: string): Promise<CreditCardRecord[]> {
    const rows = await this.db
      .select()
      .from(schema.creditCards)
      .where(and(eq(schema.creditCards.userId, userId), isNull(schema.creditCards.archivedAt)));
    return rows.map((r) => ({
      id: r.id,
      userId: r.userId,
      connectionId: r.connectionId,
      name: r.name,
      institution: r.institution,
      brand: r.brand,
      last4: r.last4,
      limitCents: Number(r.limitCents),
      closingDay: r.closingDay,
      dueDay: r.dueDay,
      color: r.color,
      defaultAccountId: r.defaultAccountId,
      externalCardId: r.externalCardId,
      archivedAt: toIso(r.archivedAt),
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async getCreditCard(userId: string, cardId: string): Promise<CreditCardRecord | null> {
    const list = await this.listCreditCards(userId);
    return list.find((c) => c.id === cardId) ?? null;
  }

  async saveCreditCard(userId: string, card: CreditCardRecord): Promise<CreditCardRecord> {
    if (card.userId !== userId) throw new Error("FORBIDDEN");
    await this.db
      .insert(schema.creditCards)
      .values({
        id: card.id,
        userId,
        connectionId: card.connectionId,
        name: card.name,
        institution: card.institution,
        brand: card.brand,
        last4: card.last4,
        limitCents: card.limitCents,
        closingDay: card.closingDay,
        dueDay: card.dueDay,
        color: card.color,
        defaultAccountId: card.defaultAccountId,
        externalCardId: card.externalCardId,
        archivedAt: card.archivedAt ? new Date(card.archivedAt) : null,
      })
      .onConflictDoUpdate({
        target: schema.creditCards.id,
        set: {
          name: card.name,
          institution: card.institution,
          brand: card.brand,
          last4: card.last4,
          limitCents: card.limitCents,
          closingDay: card.closingDay,
          dueDay: card.dueDay,
          color: card.color,
          defaultAccountId: card.defaultAccountId,
        },
      });
    return card;
  }

  async deleteCreditCard(userId: string, cardId: string): Promise<boolean> {
    const res = await this.db
      .delete(schema.creditCards)
      .where(and(eq(schema.creditCards.userId, userId), eq(schema.creditCards.id, cardId)))
      .returning({ id: schema.creditCards.id });
    return res.length > 0;
  }

  async listInvoices(userId: string, cardId?: string): Promise<CardInvoiceRecord[]> {
    const cond = cardId
      ? and(eq(schema.cardInvoices.userId, userId), eq(schema.cardInvoices.creditCardId, cardId))
      : eq(schema.cardInvoices.userId, userId);
    const rows = await this.db.select().from(schema.cardInvoices).where(cond);
    return rows.map((r) => ({
      id: r.id,
      userId: r.userId,
      creditCardId: r.creditCardId,
      referenceMonth: r.referenceMonth,
      closingDate: String(r.closingDate),
      dueDate: String(r.dueDate),
      totalCents: Number(r.totalCents),
      paidCents: Number(r.paidCents),
      status: r.status as CardInvoiceRecord["status"],
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async getInvoice(userId: string, invoiceId: string): Promise<CardInvoiceRecord | null> {
    const list = await this.listInvoices(userId);
    return list.find((i) => i.id === invoiceId) ?? null;
  }

  async saveInvoice(userId: string, inv: CardInvoiceRecord): Promise<CardInvoiceRecord> {
    if (inv.userId !== userId) throw new Error("FORBIDDEN");
    await this.db
      .insert(schema.cardInvoices)
      .values({
        id: inv.id,
        userId,
        creditCardId: inv.creditCardId,
        referenceMonth: inv.referenceMonth,
        closingDate: inv.closingDate,
        dueDate: inv.dueDate,
        totalCents: inv.totalCents,
        paidCents: inv.paidCents,
        status: inv.status,
      })
      .onConflictDoUpdate({
        target: [schema.cardInvoices.creditCardId, schema.cardInvoices.referenceMonth],
        set: {
          closingDate: inv.closingDate,
          dueDate: inv.dueDate,
          totalCents: inv.totalCents,
          paidCents: inv.paidCents,
          status: inv.status,
        },
      });
    return inv;
  }

  async listCategories(userId: string): Promise<CategoryRecord[]> {
    const rows = await this.db
      .select()
      .from(schema.categories)
      .where(or(isNull(schema.categories.userId), eq(schema.categories.userId, userId)));
    return rows.map((r) => ({
      id: r.id,
      userId: r.userId,
      name: r.name,
      kind: r.kind as CategoryRecord["kind"],
      icon: r.icon,
      color: r.color,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async saveCategory(userId: string, cat: CategoryRecord): Promise<CategoryRecord> {
    if (cat.userId !== userId) throw new Error("FORBIDDEN");
    await this.db
      .insert(schema.categories)
      .values({
        id: cat.id,
        userId,
        name: cat.name,
        kind: cat.kind,
        icon: cat.icon,
        color: cat.color,
      })
      .onConflictDoUpdate({
        target: schema.categories.id,
        set: { name: cat.name, kind: cat.kind, icon: cat.icon, color: cat.color },
      });
    return cat;
  }

  async listTransactions(userId: string): Promise<TransactionRecord[]> {
    const rows = await this.db
      .select()
      .from(schema.transactions)
      .where(eq(schema.transactions.userId, userId))
      .orderBy(desc(schema.transactions.occurredAt), desc(schema.transactions.createdAt));
    return rows.map((r) => ({
      id: r.id,
      userId: r.userId,
      accountId: r.accountId,
      creditCardId: r.creditCardId,
      invoiceId: r.invoiceId,
      categoryId: r.categoryId,
      type: r.type as TransactionRecord["type"],
      amountCents: Number(r.amountCents),
      description: r.description,
      merchantNormalized: r.merchantNormalized,
      occurredAt: String(r.occurredAt),
      competenceDate: String(r.competenceDate),
      installmentGroupId: r.installmentGroupId,
      installmentNumber: r.installmentNumber,
      installmentTotal: r.installmentTotal,
      transferGroupId: r.transferGroupId,
      status: r.status as TransactionRecord["status"],
      source: r.source as TransactionRecord["source"],
      externalId: r.externalId,
      importBatchId: r.importBatchId,
      notes: r.notes,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async getTransaction(userId: string, txId: string): Promise<TransactionRecord | null> {
    const rows = await this.db
      .select()
      .from(schema.transactions)
      .where(and(eq(schema.transactions.userId, userId), eq(schema.transactions.id, txId)))
      .limit(1);
    const r = rows[0];
    if (!r) return null;
    return {
      id: r.id,
      userId: r.userId,
      accountId: r.accountId,
      creditCardId: r.creditCardId,
      invoiceId: r.invoiceId,
      categoryId: r.categoryId,
      type: r.type as TransactionRecord["type"],
      amountCents: Number(r.amountCents),
      description: r.description,
      merchantNormalized: r.merchantNormalized,
      occurredAt: String(r.occurredAt),
      competenceDate: String(r.competenceDate),
      installmentGroupId: r.installmentGroupId,
      installmentNumber: r.installmentNumber,
      installmentTotal: r.installmentTotal,
      transferGroupId: r.transferGroupId,
      status: r.status as TransactionRecord["status"],
      source: r.source as TransactionRecord["source"],
      externalId: r.externalId,
      importBatchId: r.importBatchId,
      notes: r.notes,
      createdAt: r.createdAt.toISOString(),
    };
  }

  async saveTransaction(userId: string, tx: TransactionRecord): Promise<TransactionRecord> {
    if (tx.userId !== userId) throw new Error("FORBIDDEN");
    await this.db
      .insert(schema.transactions)
      .values({
        id: tx.id,
        userId,
        accountId: tx.accountId,
        creditCardId: tx.creditCardId,
        invoiceId: tx.invoiceId,
        categoryId: tx.categoryId,
        type: tx.type,
        amountCents: tx.amountCents,
        description: tx.description,
        merchantNormalized: tx.merchantNormalized,
        occurredAt: tx.occurredAt,
        competenceDate: tx.competenceDate,
        installmentGroupId: tx.installmentGroupId,
        installmentNumber: tx.installmentNumber,
        installmentTotal: tx.installmentTotal,
        transferGroupId: tx.transferGroupId,
        status: tx.status,
        source: tx.source,
        externalId: tx.externalId,
        importBatchId: tx.importBatchId,
        notes: tx.notes,
      })
      .onConflictDoUpdate({
        target: schema.transactions.id,
        set: {
          accountId: tx.accountId,
          creditCardId: tx.creditCardId,
          invoiceId: tx.invoiceId,
          categoryId: tx.categoryId,
          type: tx.type,
          amountCents: tx.amountCents,
          description: tx.description,
          merchantNormalized: tx.merchantNormalized,
          occurredAt: tx.occurredAt,
          competenceDate: tx.competenceDate,
          status: tx.status,
          notes: tx.notes,
        },
      });
    return tx;
  }

  async saveTransactionsBulk(
    userId: string,
    txs: TransactionRecord[],
  ): Promise<{ inserted: number; skipped: number }> {
    if (txs.length === 0) return { inserted: 0, skipped: 0 };
    for (const tx of txs) {
      if (tx.userId !== userId) throw new Error("FORBIDDEN");
    }

    let inserted = 0;
    const chunkSize = 100;
    for (let i = 0; i < txs.length; i += chunkSize) {
      const chunk = txs.slice(i, i + chunkSize).map((tx) => ({
        id: tx.id,
        userId,
        accountId: tx.accountId,
        creditCardId: tx.creditCardId,
        invoiceId: tx.invoiceId,
        categoryId: tx.categoryId,
        type: tx.type,
        amountCents: tx.amountCents,
        description: tx.description,
        merchantNormalized: tx.merchantNormalized,
        occurredAt: tx.occurredAt,
        competenceDate: tx.competenceDate,
        installmentGroupId: tx.installmentGroupId,
        installmentNumber: tx.installmentNumber,
        installmentTotal: tx.installmentTotal,
        transferGroupId: tx.transferGroupId,
        status: tx.status,
        source: tx.source,
        externalId: tx.externalId,
        importBatchId: tx.importBatchId,
        notes: tx.notes,
      }));
      const res = await this.db
        .insert(schema.transactions)
        .values(chunk)
        .onConflictDoNothing()
        .returning({ id: schema.transactions.id });
      inserted += res.length;
    }

    return { inserted, skipped: txs.length - inserted };
  }

  async deleteTransaction(userId: string, txId: string): Promise<boolean> {
    const res = await this.db
      .delete(schema.transactions)
      .where(and(eq(schema.transactions.userId, userId), eq(schema.transactions.id, txId)))
      .returning({ id: schema.transactions.id });
    return res.length > 0;
  }

  async listImportBatches(userId: string): Promise<ImportBatchRecord[]> {
    const rows = await this.db
      .select()
      .from(schema.importBatches)
      .where(eq(schema.importBatches.userId, userId))
      .orderBy(desc(schema.importBatches.createdAt));
    return rows.map((r) => ({
      id: r.id,
      userId: r.userId,
      source: r.source as ImportBatchRecord["source"],
      fileName: r.fileName,
      fileHashSha256: r.fileHashSha256,
      importedCount: r.importedCount,
      skippedCount: r.skippedCount,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async saveImportBatch(userId: string, b: ImportBatchRecord): Promise<ImportBatchRecord> {
    if (b.userId !== userId) throw new Error("FORBIDDEN");
    await this.db.insert(schema.importBatches).values({
      id: b.id,
      userId,
      source: b.source,
      fileName: b.fileName,
      fileHashSha256: b.fileHashSha256,
      importedCount: b.importedCount,
      skippedCount: b.skippedCount,
    });
    return b;
  }

  async listRecurringItems(userId: string): Promise<RecurringItemRecord[]> {
    const rows = await this.db
      .select()
      .from(schema.recurringItems)
      .where(eq(schema.recurringItems.userId, userId));
    return rows.map((r) => ({
      id: r.id,
      userId: r.userId,
      name: r.name,
      categoryId: r.categoryId,
      accountId: r.accountId,
      creditCardId: r.creditCardId,
      expectedAmountCents: Number(r.expectedAmountCents),
      frequency: r.frequency as RecurringItemRecord["frequency"],
      dueDay: r.dueDay,
      detectedAutomatically: r.detectedAutomatically,
      isSubscription: r.isSubscription,
      active: r.active,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async saveRecurringItem(userId: string, item: RecurringItemRecord): Promise<RecurringItemRecord> {
    if (item.userId !== userId) throw new Error("FORBIDDEN");
    await this.db
      .insert(schema.recurringItems)
      .values({
        id: item.id,
        userId,
        name: item.name,
        categoryId: item.categoryId,
        accountId: item.accountId,
        creditCardId: item.creditCardId,
        expectedAmountCents: item.expectedAmountCents,
        frequency: item.frequency,
        dueDay: item.dueDay,
        detectedAutomatically: item.detectedAutomatically,
        isSubscription: item.isSubscription,
        active: item.active,
      })
      .onConflictDoUpdate({
        target: schema.recurringItems.id,
        set: {
          name: item.name,
          expectedAmountCents: item.expectedAmountCents,
          frequency: item.frequency,
          dueDay: item.dueDay,
          isSubscription: item.isSubscription,
          active: item.active,
        },
      });
    return item;
  }

  async deleteRecurringItem(userId: string, id: string): Promise<boolean> {
    const res = await this.db
      .delete(schema.recurringItems)
      .where(and(eq(schema.recurringItems.userId, userId), eq(schema.recurringItems.id, id)))
      .returning({ id: schema.recurringItems.id });
    return res.length > 0;
  }

  async listInvestments(userId: string): Promise<InvestmentRecord[]> {
    const rows = await this.db
      .select()
      .from(schema.investments)
      .where(eq(schema.investments.userId, userId));
    return rows.map((r) => ({
      id: r.id,
      userId: r.userId,
      accountId: r.accountId,
      connectionId: r.connectionId,
      assetClass: r.assetClass as InvestmentRecord["assetClass"],
      name: r.name,
      ticker: r.ticker,
      institution: r.institution,
      quantity: String(r.quantity),
      investedCents: Number(r.investedCents),
      currentValueCents: Number(r.currentValueCents),
      liquidityDays: r.liquidityDays,
      maturityDate: r.maturityDate ? String(r.maturityDate) : null,
      indexer: (r.indexer as InvestmentRecord["indexer"]) ?? null,
      externalInvestmentId: r.externalInvestmentId,
      updatedAt: r.updatedAt.toISOString(),
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async getInvestment(userId: string, invId: string): Promise<InvestmentRecord | null> {
    const list = await this.listInvestments(userId);
    return list.find((i) => i.id === invId) ?? null;
  }

  async saveInvestment(userId: string, inv: InvestmentRecord): Promise<InvestmentRecord> {
    if (inv.userId !== userId) throw new Error("FORBIDDEN");
    await this.db
      .insert(schema.investments)
      .values({
        id: inv.id,
        userId,
        accountId: inv.accountId,
        connectionId: inv.connectionId,
        assetClass: inv.assetClass,
        name: inv.name,
        ticker: inv.ticker,
        institution: inv.institution,
        quantity: inv.quantity,
        investedCents: inv.investedCents,
        currentValueCents: inv.currentValueCents,
        liquidityDays: inv.liquidityDays,
        maturityDate: inv.maturityDate,
        indexer: inv.indexer,
        externalInvestmentId: inv.externalInvestmentId,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: schema.investments.id,
        set: {
          assetClass: inv.assetClass,
          name: inv.name,
          ticker: inv.ticker,
          institution: inv.institution,
          quantity: inv.quantity,
          investedCents: inv.investedCents,
          currentValueCents: inv.currentValueCents,
          liquidityDays: inv.liquidityDays,
          maturityDate: inv.maturityDate,
          indexer: inv.indexer,
          updatedAt: new Date(),
        },
      });
    return inv;
  }

  async deleteInvestment(userId: string, id: string): Promise<boolean> {
    const res = await this.db
      .delete(schema.investments)
      .where(and(eq(schema.investments.userId, userId), eq(schema.investments.id, id)))
      .returning({ id: schema.investments.id });
    return res.length > 0;
  }

  async listInvestmentSnapshots(userId: string): Promise<InvestmentSnapshotRecord[]> {
    const rows = await this.db
      .select()
      .from(schema.investmentSnapshots)
      .where(eq(schema.investmentSnapshots.userId, userId));
    return rows.map((r) => ({
      id: r.id,
      userId: r.userId,
      snapshotDate: String(r.snapshotDate),
      totalInvestedCents: Number(r.totalInvestedCents),
      totalCurrentCents: Number(r.totalCurrentCents),
      byClassJson: r.byClassJson as Record<string, number>,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async saveInvestmentSnapshot(
    userId: string,
    snap: InvestmentSnapshotRecord,
  ): Promise<InvestmentSnapshotRecord> {
    if (snap.userId !== userId) throw new Error("FORBIDDEN");
    await this.db
      .insert(schema.investmentSnapshots)
      .values({
        id: snap.id,
        userId,
        snapshotDate: snap.snapshotDate,
        totalInvestedCents: snap.totalInvestedCents,
        totalCurrentCents: snap.totalCurrentCents,
        byClassJson: snap.byClassJson,
      })
      .onConflictDoUpdate({
        target: [schema.investmentSnapshots.userId, schema.investmentSnapshots.snapshotDate],
        set: {
          totalInvestedCents: snap.totalInvestedCents,
          totalCurrentCents: snap.totalCurrentCents,
          byClassJson: snap.byClassJson,
        },
      });
    return snap;
  }

  async listBudgets(userId: string, referenceMonth?: string): Promise<BudgetRecord[]> {
    const cond = referenceMonth
      ? and(eq(schema.budgets.userId, userId), eq(schema.budgets.referenceMonth, referenceMonth))
      : eq(schema.budgets.userId, userId);
    const rows = await this.db.select().from(schema.budgets).where(cond);
    return rows.map((r) => ({
      id: r.id,
      userId: r.userId,
      categoryId: r.categoryId,
      referenceMonth: r.referenceMonth,
      limitCents: Number(r.limitCents),
      alertThresholdPct: r.alertThresholdPct,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async saveBudget(userId: string, b: BudgetRecord): Promise<BudgetRecord> {
    if (b.userId !== userId) throw new Error("FORBIDDEN");
    await this.db
      .insert(schema.budgets)
      .values({
        id: b.id,
        userId,
        categoryId: b.categoryId,
        referenceMonth: b.referenceMonth,
        limitCents: b.limitCents,
        alertThresholdPct: b.alertThresholdPct,
      })
      .onConflictDoUpdate({
        target: [schema.budgets.userId, schema.budgets.categoryId, schema.budgets.referenceMonth],
        set: { limitCents: b.limitCents, alertThresholdPct: b.alertThresholdPct },
      });
    return b;
  }

  async deleteBudget(userId: string, id: string): Promise<boolean> {
    const res = await this.db
      .delete(schema.budgets)
      .where(and(eq(schema.budgets.userId, userId), eq(schema.budgets.id, id)))
      .returning({ id: schema.budgets.id });
    return res.length > 0;
  }

  async listGoals(userId: string): Promise<GoalRecord[]> {
    const rows = await this.db.select().from(schema.goals).where(eq(schema.goals.userId, userId));
    return rows.map((r) => ({
      id: r.id,
      userId: r.userId,
      name: r.name,
      kind: r.kind as GoalRecord["kind"],
      targetCents: Number(r.targetCents),
      currentCents: Number(r.currentCents),
      targetDate: r.targetDate ? String(r.targetDate) : null,
      linkedInvestmentIds: (r.linkedInvestmentIds as string[]) ?? [],
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async saveGoal(userId: string, g: GoalRecord): Promise<GoalRecord> {
    if (g.userId !== userId) throw new Error("FORBIDDEN");
    await this.db
      .insert(schema.goals)
      .values({
        id: g.id,
        userId,
        name: g.name,
        kind: g.kind,
        targetCents: g.targetCents,
        currentCents: g.currentCents,
        targetDate: g.targetDate,
        linkedInvestmentIds: g.linkedInvestmentIds,
      })
      .onConflictDoUpdate({
        target: schema.goals.id,
        set: {
          name: g.name,
          kind: g.kind,
          targetCents: g.targetCents,
          currentCents: g.currentCents,
          targetDate: g.targetDate,
          linkedInvestmentIds: g.linkedInvestmentIds,
        },
      });
    return g;
  }

  async deleteGoal(userId: string, id: string): Promise<boolean> {
    const res = await this.db
      .delete(schema.goals)
      .where(and(eq(schema.goals.userId, userId), eq(schema.goals.id, id)))
      .returning({ id: schema.goals.id });
    return res.length > 0;
  }

  async listInsights(userId: string): Promise<InsightRecord[]> {
    const rows = await this.db
      .select()
      .from(schema.insights)
      .where(eq(schema.insights.userId, userId))
      .orderBy(desc(schema.insights.createdAt));
    return rows.map((r) => ({
      id: r.id,
      userId: r.userId,
      kind: r.kind as InsightRecord["kind"],
      severity: r.severity as InsightRecord["severity"],
      title: r.title,
      summary: r.summary,
      payloadJson: r.payloadJson as Record<string, unknown>,
      fingerprint: r.fingerprint,
      status: r.status as InsightRecord["status"],
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async saveInsight(userId: string, i: InsightRecord): Promise<InsightRecord> {
    if (i.userId !== userId) throw new Error("FORBIDDEN");
    await this.db
      .insert(schema.insights)
      .values({
        id: i.id,
        userId,
        kind: i.kind,
        severity: i.severity,
        title: i.title,
        summary: i.summary,
        payloadJson: i.payloadJson,
        fingerprint: i.fingerprint,
        status: i.status,
      })
      .onConflictDoUpdate({
        target: [schema.insights.userId, schema.insights.fingerprint],
        set: {
          severity: i.severity,
          title: i.title,
          summary: i.summary,
          payloadJson: i.payloadJson,
          status: i.status,
        },
      });
    return i;
  }

  async deleteInsight(userId: string, id: string): Promise<boolean> {
    const res = await this.db
      .delete(schema.insights)
      .where(and(eq(schema.insights.userId, userId), eq(schema.insights.id, id)))
      .returning({ id: schema.insights.id });
    return res.length > 0;
  }

  async listChatSessions(userId: string): Promise<ChatSessionRecord[]> {
    const rows = await this.db
      .select()
      .from(schema.chatSessions)
      .where(eq(schema.chatSessions.userId, userId))
      .orderBy(desc(schema.chatSessions.updatedAt));
    return rows.map((r) => ({
      id: r.id,
      userId: r.userId,
      title: r.title,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    }));
  }

  async saveChatSession(userId: string, s: ChatSessionRecord): Promise<ChatSessionRecord> {
    if (s.userId !== userId) throw new Error("FORBIDDEN");
    await this.db
      .insert(schema.chatSessions)
      .values({ id: s.id, userId, title: s.title, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: schema.chatSessions.id,
        set: { title: s.title, updatedAt: new Date() },
      });
    return s;
  }

  async listChatMessages(userId: string, sessionId: string): Promise<ChatMessageRecord[]> {
    const rows = await this.db
      .select()
      .from(schema.chatMessages)
      .where(
        and(eq(schema.chatMessages.userId, userId), eq(schema.chatMessages.sessionId, sessionId)),
      );
    return rows.map((r) => ({
      id: r.id,
      userId: r.userId,
      sessionId: r.sessionId,
      role: r.role as ChatMessageRecord["role"],
      content: r.content,
      richCardsJson: (r.richCardsJson as RichCard[] | null) ?? null,
      toolsUsedJson: (r.toolsUsedJson as string[] | null) ?? null,
      provider: r.provider,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async saveChatMessage(userId: string, m: ChatMessageRecord): Promise<ChatMessageRecord> {
    if (m.userId !== userId) throw new Error("FORBIDDEN");
    await this.db.insert(schema.chatMessages).values({
      id: m.id,
      userId,
      sessionId: m.sessionId,
      role: m.role,
      content: m.content,
      richCardsJson: m.richCardsJson,
      toolsUsedJson: m.toolsUsedJson,
      provider: m.provider,
    });
    return m;
  }

  async hasWebhookEvent(provider: string, eventId: string): Promise<boolean> {
    const rows = await this.db
      .select({ id: schema.webhookEvents.id })
      .from(schema.webhookEvents)
      .where(
        and(
          eq(schema.webhookEvents.provider, provider),
          eq(schema.webhookEvents.eventId, eventId),
        ),
      )
      .limit(1);
    return rows.length > 0;
  }

  async recordWebhookEvent(provider: string, eventId: string, payloadHash: string): Promise<void> {
    await this.db
      .insert(schema.webhookEvents)
      .values({ provider, eventId, payloadHash })
      .onConflictDoNothing();
  }

  async appendAuditLog(entry: AuditLogRecord): Promise<void> {
    await this.db.insert(schema.auditLogs).values({
      id: entry.id,
      userId: entry.userId,
      action: entry.action,
      entity: entry.entity,
      entityId: entry.entityId,
      metadataJson: entry.metadataJson,
    });
  }
}
