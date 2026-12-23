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

/**
 * Contrato único de persistência do Financees.
 * REGRA DE SEGURANÇA (IDOR / Multi-tenancy):
 * Toda operação de leitura/escrita recebe `userId` explicitamente.
 */
export interface FinanceRepository {
  // Perfis & Auth local
  getProfile(userId: string): Promise<ProfileRecord | null>;
  upsertProfile(profile: ProfileRecord): Promise<ProfileRecord>;
  getLocalUserByEmail(email: string): Promise<LocalAuthUser | null>;
  getLocalUserById(userId: string): Promise<LocalAuthUser | null>;
  createLocalUser(user: LocalAuthUser): Promise<LocalAuthUser>;
  deleteUserCompletely(userId: string): Promise<void>;

  // Snapshot completo do usuário (usado por serviços e exportação LGPD)
  getUserSnapshot(userId: string): Promise<UserFinancialSnapshot>;

  // Contas
  listAccounts(userId: string): Promise<AccountRecord[]>;
  getAccount(userId: string, accountId: string): Promise<AccountRecord | null>;
  saveAccount(userId: string, account: AccountRecord): Promise<AccountRecord>;
  deleteAccount(userId: string, accountId: string): Promise<boolean>;

  // Conexões bancárias
  listConnections(userId: string): Promise<BankConnectionRecord[]>;
  saveConnection(userId: string, connection: BankConnectionRecord): Promise<BankConnectionRecord>;
  deleteConnection(userId: string, connectionId: string): Promise<boolean>;

  // Cartões & Faturas
  listCreditCards(userId: string): Promise<CreditCardRecord[]>;
  getCreditCard(userId: string, cardId: string): Promise<CreditCardRecord | null>;
  saveCreditCard(userId: string, card: CreditCardRecord): Promise<CreditCardRecord>;
  deleteCreditCard(userId: string, cardId: string): Promise<boolean>;

  listInvoices(userId: string, cardId?: string): Promise<CardInvoiceRecord[]>;
  getInvoice(userId: string, invoiceId: string): Promise<CardInvoiceRecord | null>;
  saveInvoice(userId: string, invoice: CardInvoiceRecord): Promise<CardInvoiceRecord>;

  // Categorias
  listCategories(userId: string): Promise<CategoryRecord[]>;
  saveCategory(userId: string, category: CategoryRecord): Promise<CategoryRecord>;

  // Transações
  listTransactions(userId: string): Promise<TransactionRecord[]>;
  getTransaction(userId: string, txId: string): Promise<TransactionRecord | null>;
  saveTransaction(userId: string, tx: TransactionRecord): Promise<TransactionRecord>;
  saveTransactionsBulk(userId: string, txs: TransactionRecord[]): Promise<{ inserted: number; skipped: number }>;
  deleteTransaction(userId: string, txId: string): Promise<boolean>;

  // Import batches
  listImportBatches(userId: string): Promise<ImportBatchRecord[]>;
  saveImportBatch(userId: string, batch: ImportBatchRecord): Promise<ImportBatchRecord>;

  // Recorrências / Assinaturas
  listRecurringItems(userId: string): Promise<RecurringItemRecord[]>;
  saveRecurringItem(userId: string, item: RecurringItemRecord): Promise<RecurringItemRecord>;
  deleteRecurringItem(userId: string, itemId: string): Promise<boolean>;

  // Investimentos & Snapshots
  listInvestments(userId: string): Promise<InvestmentRecord[]>;
  getInvestment(userId: string, invId: string): Promise<InvestmentRecord | null>;
  saveInvestment(userId: string, inv: InvestmentRecord): Promise<InvestmentRecord>;
  deleteInvestment(userId: string, invId: string): Promise<boolean>;
  listInvestmentSnapshots(userId: string): Promise<InvestmentSnapshotRecord[]>;
  saveInvestmentSnapshot(userId: string, snap: InvestmentSnapshotRecord): Promise<InvestmentSnapshotRecord>;

  // Orçamentos & Metas
  listBudgets(userId: string, referenceMonth?: string): Promise<BudgetRecord[]>;
  saveBudget(userId: string, budget: BudgetRecord): Promise<BudgetRecord>;
  deleteBudget(userId: string, budgetId: string): Promise<boolean>;

  listGoals(userId: string): Promise<GoalRecord[]>;
  saveGoal(userId: string, goal: GoalRecord): Promise<GoalRecord>;
  deleteGoal(userId: string, goalId: string): Promise<boolean>;

  // Insights
  listInsights(userId: string): Promise<InsightRecord[]>;
  saveInsight(userId: string, insight: InsightRecord): Promise<InsightRecord>;
  deleteInsight(userId: string, insightId: string): Promise<boolean>;

  // Chat Copiloto
  listChatSessions(userId: string): Promise<ChatSessionRecord[]>;
  saveChatSession(userId: string, session: ChatSessionRecord): Promise<ChatSessionRecord>;
  listChatMessages(userId: string, sessionId: string): Promise<ChatMessageRecord[]>;
  saveChatMessage(userId: string, message: ChatMessageRecord): Promise<ChatMessageRecord>;

  // Webhooks idempotentes & Auditoria
  hasWebhookEvent(provider: string, eventId: string): Promise<boolean>;
  recordWebhookEvent(provider: string, eventId: string, payloadHash: string): Promise<void>;
  appendAuditLog(entry: AuditLogRecord): Promise<void>;
}
