import fs from "node:fs";
import path from "node:path";
import { DEFAULT_SYSTEM_CATEGORIES } from "./defaults";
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
  TransactionRecord,
  UserFinancialSnapshot,
} from "./types";

interface LocalStoreData {
  version: number;
  localUsers: LocalAuthUser[];
  profiles: ProfileRecord[];
  connections: BankConnectionRecord[];
  accounts: AccountRecord[];
  creditCards: CreditCardRecord[];
  invoices: CardInvoiceRecord[];
  categories: CategoryRecord[];
  transactions: TransactionRecord[];
  recurringItems: RecurringItemRecord[];
  investments: InvestmentRecord[];
  investmentSnapshots: InvestmentSnapshotRecord[];
  budgets: BudgetRecord[];
  goals: GoalRecord[];
  insights: InsightRecord[];
  chatSessions: ChatSessionRecord[];
  chatMessages: ChatMessageRecord[];
  importBatches: ImportBatchRecord[];
  webhookEvents: Array<{ provider: string; eventId: string; payloadHash: string; processedAt: string }>;
  auditLogs: AuditLogRecord[];
}

function emptyStore(): LocalStoreData {
  return {
    version: 1,
    localUsers: [],
    profiles: [],
    connections: [],
    accounts: [],
    creditCards: [],
    invoices: [],
    categories: [],
    transactions: [],
    recurringItems: [],
    investments: [],
    investmentSnapshots: [],
    budgets: [],
    goals: [],
    insights: [],
    chatSessions: [],
    chatMessages: [],
    importBatches: [],
    webhookEvents: [],
    auditLogs: [],
  };
}

function upsertById<T extends { id: string }>(arr: T[], item: T): T {
  const idx = arr.findIndex((x) => x.id === item.id);
  if (idx >= 0) arr[idx] = item;
  else arr.push(item);
  return item;
}

export class LocalFileRepository implements FinanceRepository {
  private readonly filePath: string;
  private cache: LocalStoreData | null = null;

  constructor(filePath?: string) {
    this.filePath =
      filePath ??
      path.join(process.cwd(), ".financees-local", "store.json");
  }

  private load(): LocalStoreData {
    if (this.cache) return this.cache;
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, "utf8");
        const parsed = JSON.parse(raw) as Partial<LocalStoreData>;
        this.cache = { ...emptyStore(), ...parsed };
        return this.cache;
      }
    } catch {

      throw new Error("Não foi possível ler o banco local (.financees-local/store.json).");
    }
    this.cache = emptyStore();
    return this.cache;
  }

  private persist(data: LocalStoreData) {
    this.cache = data;
    const dir = path.dirname(this.filePath);
    fs.mkdirSync(dir, { recursive: true });
    const tmp = `${this.filePath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), "utf8");
    fs.renameSync(tmp, this.filePath);
  }

  async getProfile(userId: string): Promise<ProfileRecord | null> {
    const db = this.load();
    return db.profiles.find((p) => p.id === userId) ?? null;
  }

  async upsertProfile(profile: ProfileRecord): Promise<ProfileRecord> {
    const db = this.load();
    const saved = upsertById(db.profiles, profile);
    this.persist(db);
    return saved;
  }

  async getLocalUserByEmail(email: string): Promise<LocalAuthUser | null> {
    const db = this.load();
    const normalized = email.trim().toLowerCase();
    return db.localUsers.find((u) => u.email.toLowerCase() === normalized) ?? null;
  }

  async getLocalUserById(userId: string): Promise<LocalAuthUser | null> {
    const db = this.load();
    return db.localUsers.find((u) => u.id === userId) ?? null;
  }

  async createLocalUser(user: LocalAuthUser): Promise<LocalAuthUser> {
    const db = this.load();
    const existing = db.localUsers.find(
      (u) => u.email.toLowerCase() === user.email.toLowerCase(),
    );
    if (existing) {
      throw new Error("EMAIL_ALREADY_EXISTS");
    }
    db.localUsers.push(user);
    this.persist(db);
    return user;
  }

  async deleteUserCompletely(userId: string): Promise<void> {
    const db = this.load();
    db.localUsers = db.localUsers.filter((x) => x.id !== userId);
    db.profiles = db.profiles.filter((x) => x.id !== userId);
    db.connections = db.connections.filter((x) => x.userId !== userId);
    db.accounts = db.accounts.filter((x) => x.userId !== userId);
    db.creditCards = db.creditCards.filter((x) => x.userId !== userId);
    db.invoices = db.invoices.filter((x) => x.userId !== userId);
    db.categories = db.categories.filter((x) => x.userId !== userId);
    db.transactions = db.transactions.filter((x) => x.userId !== userId);
    db.recurringItems = db.recurringItems.filter((x) => x.userId !== userId);
    db.investments = db.investments.filter((x) => x.userId !== userId);
    db.investmentSnapshots = db.investmentSnapshots.filter((x) => x.userId !== userId);
    db.budgets = db.budgets.filter((x) => x.userId !== userId);
    db.goals = db.goals.filter((x) => x.userId !== userId);
    db.insights = db.insights.filter((x) => x.userId !== userId);
    db.chatSessions = db.chatSessions.filter((x) => x.userId !== userId);
    db.chatMessages = db.chatMessages.filter((x) => x.userId !== userId);
    db.importBatches = db.importBatches.filter((x) => x.userId !== userId);
    this.persist(db);
  }

  async getUserSnapshot(userId: string): Promise<UserFinancialSnapshot> {
    const db = this.load();
    return {
      profile: db.profiles.find((x) => x.id === userId) ?? null,
      connections: db.connections.filter((x) => x.userId === userId),
      accounts: db.accounts.filter((x) => x.userId === userId && !x.archivedAt),
      creditCards: db.creditCards.filter((x) => x.userId === userId && !x.archivedAt),
      invoices: db.invoices.filter((x) => x.userId === userId),
      categories: [
        ...DEFAULT_SYSTEM_CATEGORIES,
        ...db.categories.filter((x) => x.userId === userId),
      ],
      transactions: db.transactions
        .filter((x) => x.userId === userId)
        .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt) || b.createdAt.localeCompare(a.createdAt)),
      recurringItems: db.recurringItems.filter((x) => x.userId === userId),
      investments: db.investments.filter((x) => x.userId === userId),
      investmentSnapshots: db.investmentSnapshots
        .filter((x) => x.userId === userId)
        .sort((a, b) => a.snapshotDate.localeCompare(b.snapshotDate)),
      budgets: db.budgets.filter((x) => x.userId === userId),
      goals: db.goals.filter((x) => x.userId === userId),
      insights: db.insights
        .filter((x) => x.userId === userId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      importBatches: db.importBatches
        .filter((x) => x.userId === userId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      chatSessions: db.chatSessions
        .filter((x) => x.userId === userId)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
      chatMessages: db.chatMessages
        .filter((x) => x.userId === userId)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    };
  }

  async listAccounts(userId: string): Promise<AccountRecord[]> {
    return this.load().accounts.filter((x) => x.userId === userId && !x.archivedAt);
  }

  async getAccount(userId: string, accountId: string): Promise<AccountRecord | null> {
    return this.load().accounts.find((x) => x.userId === userId && x.id === accountId) ?? null;
  }

  async saveAccount(userId: string, account: AccountRecord): Promise<AccountRecord> {
    const db = this.load();
    if (account.userId !== userId) throw new Error("FORBIDDEN");
    upsertById(db.accounts, account);
    this.persist(db);
    return account;
  }

  async deleteAccount(userId: string, accountId: string): Promise<boolean> {
    const db = this.load();
    const before = db.accounts.length;
    db.accounts = db.accounts.filter((x) => !(x.userId === userId && x.id === accountId));
    const changed = db.accounts.length !== before;
    if (changed) this.persist(db);
    return changed;
  }

  async listConnections(userId: string): Promise<BankConnectionRecord[]> {
    return this.load().connections.filter((x) => x.userId === userId);
  }

  async findConnectionByExternalItemId(
    provider: string,
    externalItemId: string,
  ): Promise<BankConnectionRecord | null> {
    return (
      this.load().connections.find(
        (x) => x.provider === provider && x.externalItemId === externalItemId,
      ) ?? null
    );
  }

  async saveConnection(
    userId: string,
    connection: BankConnectionRecord,
  ): Promise<BankConnectionRecord> {
    const db = this.load();
    if (connection.userId !== userId) throw new Error("FORBIDDEN");
    upsertById(db.connections, connection);
    this.persist(db);
    return connection;
  }

  async deleteConnection(userId: string, connectionId: string): Promise<boolean> {
    const db = this.load();
    const before = db.connections.length;
    db.connections = db.connections.filter(
      (x) => !(x.userId === userId && x.id === connectionId),
    );
    const changed = db.connections.length !== before;
    if (changed) this.persist(db);
    return changed;
  }

  async listCreditCards(userId: string): Promise<CreditCardRecord[]> {
    return this.load().creditCards.filter((x) => x.userId === userId && !x.archivedAt);
  }

  async getCreditCard(userId: string, cardId: string): Promise<CreditCardRecord | null> {
    return this.load().creditCards.find((x) => x.userId === userId && x.id === cardId) ?? null;
  }

  async saveCreditCard(userId: string, card: CreditCardRecord): Promise<CreditCardRecord> {
    const db = this.load();
    if (card.userId !== userId) throw new Error("FORBIDDEN");
    upsertById(db.creditCards, card);
    this.persist(db);
    return card;
  }

  async deleteCreditCard(userId: string, cardId: string): Promise<boolean> {
    const db = this.load();
    const before = db.creditCards.length;
    db.creditCards = db.creditCards.filter((x) => !(x.userId === userId && x.id === cardId));
    db.invoices = db.invoices.filter((x) => !(x.userId === userId && x.creditCardId === cardId));
    const changed = db.creditCards.length !== before;
    if (changed) this.persist(db);
    return changed;
  }

  async listInvoices(userId: string, cardId?: string): Promise<CardInvoiceRecord[]> {
    return this.load()
      .invoices.filter(
        (x) => x.userId === userId && (!cardId || x.creditCardId === cardId),
      )
      .sort((a, b) => a.referenceMonth.localeCompare(b.referenceMonth));
  }

  async getInvoice(userId: string, invoiceId: string): Promise<CardInvoiceRecord | null> {
    return this.load().invoices.find((x) => x.userId === userId && x.id === invoiceId) ?? null;
  }

  async saveInvoice(userId: string, invoice: CardInvoiceRecord): Promise<CardInvoiceRecord> {
    const db = this.load();
    if (invoice.userId !== userId) throw new Error("FORBIDDEN");
    const existingIdx = db.invoices.findIndex(
      (x) =>
        x.userId === userId &&
        (x.id === invoice.id ||
          (x.creditCardId === invoice.creditCardId &&
            x.referenceMonth === invoice.referenceMonth)),
    );
    if (existingIdx >= 0) db.invoices[existingIdx] = invoice;
    else db.invoices.push(invoice);
    this.persist(db);
    return invoice;
  }

  async listCategories(userId: string): Promise<CategoryRecord[]> {
    const custom = this.load().categories.filter((x) => x.userId === userId);
    return [...DEFAULT_SYSTEM_CATEGORIES, ...custom];
  }

  async saveCategory(userId: string, category: CategoryRecord): Promise<CategoryRecord> {
    const db = this.load();
    if (category.userId !== userId) throw new Error("FORBIDDEN");
    upsertById(db.categories, category);
    this.persist(db);
    return category;
  }

  async listTransactions(userId: string): Promise<TransactionRecord[]> {
    return this.load()
      .transactions.filter((x) => x.userId === userId)
      .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt) || b.createdAt.localeCompare(a.createdAt));
  }

  async getTransaction(userId: string, txId: string): Promise<TransactionRecord | null> {
    return this.load().transactions.find((x) => x.userId === userId && x.id === txId) ?? null;
  }

  async saveTransaction(userId: string, tx: TransactionRecord): Promise<TransactionRecord> {
    const db = this.load();
    if (tx.userId !== userId) throw new Error("FORBIDDEN");
    upsertById(db.transactions, tx);
    this.persist(db);
    return tx;
  }

  async saveTransactionsBulk(
    userId: string,
    txs: TransactionRecord[],
  ): Promise<{ inserted: number; skipped: number }> {
    const db = this.load();
    let inserted = 0;
    let skipped = 0;
    for (const tx of txs) {
      if (tx.userId !== userId) throw new Error("FORBIDDEN");
      if (tx.externalId) {
        const dup = db.transactions.some(
          (existing) =>
            existing.userId === userId &&
            existing.source === tx.source &&
            existing.externalId === tx.externalId,
        );
        if (dup) {
          skipped += 1;
          continue;
        }
      }
      db.transactions.push(tx);
      inserted += 1;
    }
    this.persist(db);
    return { inserted, skipped };
  }

  async deleteTransaction(userId: string, txId: string): Promise<boolean> {
    const db = this.load();
    const before = db.transactions.length;
    db.transactions = db.transactions.filter((x) => !(x.userId === userId && x.id === txId));
    const changed = db.transactions.length !== before;
    if (changed) this.persist(db);
    return changed;
  }

  async listImportBatches(userId: string): Promise<ImportBatchRecord[]> {
    return this.load()
      .importBatches.filter((x) => x.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async saveImportBatch(userId: string, batch: ImportBatchRecord): Promise<ImportBatchRecord> {
    const db = this.load();
    if (batch.userId !== userId) throw new Error("FORBIDDEN");
    upsertById(db.importBatches, batch);
    this.persist(db);
    return batch;
  }

  async listRecurringItems(userId: string): Promise<RecurringItemRecord[]> {
    return this.load().recurringItems.filter((x) => x.userId === userId);
  }

  async saveRecurringItem(
    userId: string,
    item: RecurringItemRecord,
  ): Promise<RecurringItemRecord> {
    const db = this.load();
    if (item.userId !== userId) throw new Error("FORBIDDEN");
    upsertById(db.recurringItems, item);
    this.persist(db);
    return item;
  }

  async deleteRecurringItem(userId: string, itemId: string): Promise<boolean> {
    const db = this.load();
    const before = db.recurringItems.length;
    db.recurringItems = db.recurringItems.filter(
      (x) => !(x.userId === userId && x.id === itemId),
    );
    const changed = db.recurringItems.length !== before;
    if (changed) this.persist(db);
    return changed;
  }

  async listInvestments(userId: string): Promise<InvestmentRecord[]> {
    return this.load().investments.filter((x) => x.userId === userId);
  }

  async getInvestment(userId: string, invId: string): Promise<InvestmentRecord | null> {
    return this.load().investments.find((x) => x.userId === userId && x.id === invId) ?? null;
  }

  async saveInvestment(userId: string, inv: InvestmentRecord): Promise<InvestmentRecord> {
    const db = this.load();
    if (inv.userId !== userId) throw new Error("FORBIDDEN");
    upsertById(db.investments, inv);
    this.persist(db);
    return inv;
  }

  async deleteInvestment(userId: string, invId: string): Promise<boolean> {
    const db = this.load();
    const before = db.investments.length;
    db.investments = db.investments.filter((x) => !(x.userId === userId && x.id === invId));
    const changed = db.investments.length !== before;
    if (changed) this.persist(db);
    return changed;
  }

  async listInvestmentSnapshots(userId: string): Promise<InvestmentSnapshotRecord[]> {
    return this.load()
      .investmentSnapshots.filter((x) => x.userId === userId)
      .sort((a, b) => a.snapshotDate.localeCompare(b.snapshotDate));
  }

  async saveInvestmentSnapshot(
    userId: string,
    snap: InvestmentSnapshotRecord,
  ): Promise<InvestmentSnapshotRecord> {
    const db = this.load();
    if (snap.userId !== userId) throw new Error("FORBIDDEN");
    const idx = db.investmentSnapshots.findIndex(
      (x) => x.userId === userId && x.snapshotDate === snap.snapshotDate,
    );
    if (idx >= 0) db.investmentSnapshots[idx] = snap;
    else db.investmentSnapshots.push(snap);
    this.persist(db);
    return snap;
  }

  async listBudgets(userId: string, referenceMonth?: string): Promise<BudgetRecord[]> {
    return this.load().budgets.filter(
      (x) =>
        x.userId === userId &&
        (!referenceMonth || x.referenceMonth === referenceMonth),
    );
  }

  async saveBudget(userId: string, budget: BudgetRecord): Promise<BudgetRecord> {
    const db = this.load();
    if (budget.userId !== userId) throw new Error("FORBIDDEN");
    const idx = db.budgets.findIndex(
      (x) =>
        x.userId === userId &&
        (x.id === budget.id ||
          (x.categoryId === budget.categoryId &&
            x.referenceMonth === budget.referenceMonth)),
    );
    if (idx >= 0) db.budgets[idx] = budget;
    else db.budgets.push(budget);
    this.persist(db);
    return budget;
  }

  async deleteBudget(userId: string, budgetId: string): Promise<boolean> {
    const db = this.load();
    const before = db.budgets.length;
    db.budgets = db.budgets.filter((x) => !(x.userId === userId && x.id === budgetId));
    const changed = db.budgets.length !== before;
    if (changed) this.persist(db);
    return changed;
  }

  async listGoals(userId: string): Promise<GoalRecord[]> {
    return this.load().goals.filter((x) => x.userId === userId);
  }

  async saveGoal(userId: string, goal: GoalRecord): Promise<GoalRecord> {
    const db = this.load();
    if (goal.userId !== userId) throw new Error("FORBIDDEN");
    upsertById(db.goals, goal);
    this.persist(db);
    return goal;
  }

  async deleteGoal(userId: string, goalId: string): Promise<boolean> {
    const db = this.load();
    const before = db.goals.length;
    db.goals = db.goals.filter((x) => !(x.userId === userId && x.id === goalId));
    const changed = db.goals.length !== before;
    if (changed) this.persist(db);
    return changed;
  }

  async listInsights(userId: string): Promise<InsightRecord[]> {
    return this.load()
      .insights.filter((x) => x.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async saveInsight(userId: string, insight: InsightRecord): Promise<InsightRecord> {
    const db = this.load();
    if (insight.userId !== userId) throw new Error("FORBIDDEN");
    const idx = db.insights.findIndex(
      (x) =>
        x.userId === userId &&
        (x.id === insight.id || x.fingerprint === insight.fingerprint),
    );
    if (idx >= 0) db.insights[idx] = insight;
    else db.insights.push(insight);
    this.persist(db);
    return insight;
  }

  async deleteInsight(userId: string, insightId: string): Promise<boolean> {
    const db = this.load();
    const before = db.insights.length;
    db.insights = db.insights.filter((x) => !(x.userId === userId && x.id === insightId));
    const changed = db.insights.length !== before;
    if (changed) this.persist(db);
    return changed;
  }

  async listChatSessions(userId: string): Promise<ChatSessionRecord[]> {
    return this.load()
      .chatSessions.filter((x) => x.userId === userId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async saveChatSession(
    userId: string,
    session: ChatSessionRecord,
  ): Promise<ChatSessionRecord> {
    const db = this.load();
    if (session.userId !== userId) throw new Error("FORBIDDEN");
    upsertById(db.chatSessions, session);
    this.persist(db);
    return session;
  }

  async listChatMessages(userId: string, sessionId: string): Promise<ChatMessageRecord[]> {
    return this.load()
      .chatMessages.filter((x) => x.userId === userId && x.sessionId === sessionId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  async saveChatMessage(
    userId: string,
    message: ChatMessageRecord,
  ): Promise<ChatMessageRecord> {
    const db = this.load();
    if (message.userId !== userId) throw new Error("FORBIDDEN");
    upsertById(db.chatMessages, message);
    this.persist(db);
    return message;
  }

  async hasWebhookEvent(provider: string, eventId: string): Promise<boolean> {
    return this.load().webhookEvents.some(
      (e) => e.provider === provider && e.eventId === eventId,
    );
  }

  async recordWebhookEvent(
    provider: string,
    eventId: string,
    payloadHash: string,
  ): Promise<void> {
    const db = this.load();
    db.webhookEvents.push({
      provider,
      eventId,
      payloadHash,
      processedAt: new Date().toISOString(),
    });
    this.persist(db);
  }

  async appendAuditLog(entry: AuditLogRecord): Promise<void> {
    const db = this.load();
    db.auditLogs.push(entry);
    if (db.auditLogs.length > 2000) {
      db.auditLogs = db.auditLogs.slice(-2000);
    }
    this.persist(db);
  }
}
