export type AccountType = "checking" | "savings" | "wallet" | "brokerage";
export type TransactionType = "income" | "expense" | "transfer" | "invoice_payment";
export type TransactionStatus = "pending" | "posted" | "canceled";
export type DataSource = "manual" | "ofx_csv" | "pluggy";
export type InvoiceStatus = "open" | "closed" | "paid" | "partial" | "overdue";
export type CategoryKind = "income" | "expense" | "transfer" | "investment";
export type AssetClass =
  | "fixed_income"
  | "fund"
  | "stock"
  | "fii"
  | "etf"
  | "crypto"
  | "pension"
  | "other";
export type InvestmentIndexer = "CDI" | "IPCA" | "PRE" | "VAR";
export type GoalKind =
  | "emergency_fund"
  | "purchase"
  | "retirement"
  | "debt_payoff"
  | "custom";
export type InsightKind =
  | "duplicate_charge"
  | "forgotten_subscription"
  | "spending_spike"
  | "high_invoice"
  | "upcoming_bill"
  | "budget_exceeded"
  | "high_installment_load";
export type InsightSeverity = "info" | "warning" | "critical";
export type InsightStatus = "unread" | "read" | "dismissed" | "resolved";
export type ConnectionStatus = "active" | "updating" | "login_error" | "revoked";

export interface ProfileRecord {
  id: string;
  email: string;
  fullName: string;
  currency: string;
  privacyConsentAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LocalAuthUser {
  id: string;
  email: string;
  fullName: string;
  passwordHash: string;
  passwordSalt: string;
  createdAt: string;
}

export interface BankConnectionRecord {
  id: string;
  userId: string;
  provider: DataSource;
  institutionName: string;
  externalItemId: string | null;
  status: ConnectionStatus;
  consentExpiresAt: string | null;
  lastSyncedAt: string | null;
  createdAt: string;
}

export interface AccountRecord {
  id: string;
  userId: string;
  connectionId: string | null;
  name: string;
  institution: string;
  type: AccountType;
  balanceCents: number;
  currency: string;
  includeInNetWorth: boolean;
  color: string;
  externalAccountId: string | null;
  archivedAt: string | null;
  createdAt: string;
}

export interface CreditCardRecord {
  id: string;
  userId: string;
  connectionId: string | null;
  name: string;
  institution: string;
  brand: string;
  last4: string;
  limitCents: number;
  closingDay: number;
  dueDay: number;
  color: string;
  defaultAccountId: string | null;
  externalCardId: string | null;
  archivedAt: string | null;
  createdAt: string;
}

export interface CardInvoiceRecord {
  id: string;
  userId: string;
  creditCardId: string;
  referenceMonth: string; // YYYY-MM
  closingDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  totalCents: number;
  paidCents: number;
  status: InvoiceStatus;
  createdAt: string;
}

export interface CategoryRecord {
  id: string;
  userId: string | null;
  name: string;
  kind: CategoryKind;
  icon: string;
  color: string;
  createdAt: string;
}

export interface TransactionRecord {
  id: string;
  userId: string;
  accountId: string | null;
  creditCardId: string | null;
  invoiceId: string | null;
  categoryId: string | null;
  type: TransactionType;
  amountCents: number;
  description: string;
  merchantNormalized: string;
  occurredAt: string; // YYYY-MM-DD
  competenceDate: string; // YYYY-MM-DD
  installmentGroupId: string | null;
  installmentNumber: number | null;
  installmentTotal: number | null;
  transferGroupId: string | null;
  status: TransactionStatus;
  source: DataSource;
  externalId: string | null;
  importBatchId: string | null;
  notes: string | null;
  createdAt: string;
}

export interface RecurringItemRecord {
  id: string;
  userId: string;
  name: string;
  categoryId: string | null;
  accountId: string | null;
  creditCardId: string | null;
  expectedAmountCents: number;
  frequency: "weekly" | "monthly" | "yearly";
  dueDay: number;
  detectedAutomatically: boolean;
  isSubscription: boolean;
  active: boolean;
  createdAt: string;
}

export interface InvestmentRecord {
  id: string;
  userId: string;
  accountId: string | null;
  connectionId: string | null;
  assetClass: AssetClass;
  name: string;
  ticker: string | null;
  institution: string;
  quantity: string;
  investedCents: number;
  currentValueCents: number;
  liquidityDays: number;
  maturityDate: string | null;
  indexer: InvestmentIndexer | null;
  externalInvestmentId: string | null;
  updatedAt: string;
  createdAt: string;
}

export interface InvestmentSnapshotRecord {
  id: string;
  userId: string;
  snapshotDate: string;
  totalInvestedCents: number;
  totalCurrentCents: number;
  byClassJson: Record<string, number>;
  createdAt: string;
}

export interface BudgetRecord {
  id: string;
  userId: string;
  categoryId: string;
  referenceMonth: string;
  limitCents: number;
  alertThresholdPct: number;
  createdAt: string;
}

export interface GoalRecord {
  id: string;
  userId: string;
  name: string;
  kind: GoalKind;
  targetCents: number;
  currentCents: number;
  targetDate: string | null;
  linkedInvestmentIds: string[];
  createdAt: string;
}

export interface InsightRecord {
  id: string;
  userId: string;
  kind: InsightKind;
  severity: InsightSeverity;
  title: string;
  summary: string;
  payloadJson: Record<string, unknown>;
  fingerprint: string;
  status: InsightStatus;
  createdAt: string;
}

export interface ChatSessionRecord {
  id: string;
  userId: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export interface RichCard {
  type: "metrics" | "table" | "bar_list" | "simulation";
  title: string;
  subtitle?: string;
  items?: Array<{ label: string; value: string; hint?: string; tone?: "default" | "positive" | "negative" | "warning" | "ai" }>;
  columns?: string[];
  rows?: string[][];
}

export interface ChatMessageRecord {
  id: string;
  userId: string;
  sessionId: string;
  role: "user" | "assistant";
  content: string;
  richCardsJson: RichCard[] | null;
  toolsUsedJson: string[] | null;
  provider: string | null;
  createdAt: string;
}

export interface ImportBatchRecord {
  id: string;
  userId: string;
  source: "ofx_csv" | "pluggy";
  fileName: string;
  fileHashSha256: string;
  importedCount: number;
  skippedCount: number;
  createdAt: string;
}

export interface AuditLogRecord {
  id: string;
  userId: string | null;
  action: string;
  entity: string;
  entityId: string | null;
  metadataJson: Record<string, unknown>;
  createdAt: string;
}

export interface UserFinancialSnapshot {
  profile: ProfileRecord | null;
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
  importBatches: ImportBatchRecord[];
  chatSessions: ChatSessionRecord[];
  chatMessages: ChatMessageRecord[];
}
