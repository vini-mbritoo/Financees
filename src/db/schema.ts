import {
  bigint,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const profiles = pgTable("profiles", {
  id: uuid("id").primaryKey(),
  email: text("email").notNull(),
  fullName: text("full_name").notNull(),
  currency: text("currency").notNull().default("BRL"),
  privacyConsentAt: timestamp("privacy_consent_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const bankConnections = pgTable(
  "bank_connections",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(), // manual | ofx_csv | pluggy
    institutionName: text("institution_name").notNull(),
    externalItemId: text("external_item_id"),
    status: text("status").notNull().default("active"), // active | updating | login_error | revoked
    consentExpiresAt: timestamp("consent_expires_at", { withTimezone: true }),
    lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_bank_connections_user").on(table.userId),
    uniqueIndex("uq_bank_connections_external")
      .on(table.userId, table.provider, table.externalItemId)
      .where(sql`${table.externalItemId} is not null`),
  ],
);

export const accounts = pgTable(
  "accounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    connectionId: uuid("connection_id").references(() => bankConnections.id, {
      onDelete: "set null",
    }),
    name: text("name").notNull(),
    institution: text("institution").notNull(),
    type: text("type").notNull(), // checking | savings | wallet | brokerage
    balanceCents: bigint("balance_cents", { mode: "number" }).notNull().default(0),
    currency: text("currency").notNull().default("BRL"),
    includeInNetWorth: boolean("include_in_net_worth").notNull().default(true),
    color: text("color").notNull().default("#34D399"),
    externalAccountId: text("external_account_id"),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_accounts_user").on(table.userId),
    uniqueIndex("uq_accounts_external")
      .on(table.userId, table.externalAccountId)
      .where(sql`${table.externalAccountId} is not null`),
  ],
);

export const creditCards = pgTable(
  "credit_cards",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    connectionId: uuid("connection_id").references(() => bankConnections.id, {
      onDelete: "set null",
    }),
    name: text("name").notNull(),
    institution: text("institution").notNull(),
    brand: text("brand").notNull().default("Mastercard"),
    last4: text("last4").notNull().default("0000"),
    limitCents: bigint("limit_cents", { mode: "number" }).notNull(),
    closingDay: integer("closing_day").notNull(),
    dueDay: integer("due_day").notNull(),
    color: text("color").notNull().default("#34D399"),
    defaultAccountId: uuid("default_account_id").references(() => accounts.id, {
      onDelete: "set null",
    }),
    externalCardId: text("external_card_id"),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_credit_cards_user").on(table.userId),
    check("chk_closing_day", sql`${table.closingDay} >= 1 and ${table.closingDay} <= 31`),
    check("chk_due_day", sql`${table.dueDay} >= 1 and ${table.dueDay} <= 31`),
    check("chk_limit_positive", sql`${table.limitCents} >= 0`),
  ],
);

export const cardInvoices = pgTable(
  "card_invoices",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    creditCardId: uuid("credit_card_id")
      .notNull()
      .references(() => creditCards.id, { onDelete: "cascade" }),
    referenceMonth: text("reference_month").notNull(), // YYYY-MM
    closingDate: date("closing_date").notNull(),
    dueDate: date("due_date").notNull(),
    totalCents: bigint("total_cents", { mode: "number" }).notNull().default(0),
    paidCents: bigint("paid_cents", { mode: "number" }).notNull().default(0),
    status: text("status").notNull().default("open"), // open | closed | paid | partial | overdue
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_card_invoices_user_month").on(table.userId, table.referenceMonth),
    uniqueIndex("uq_card_invoice_month").on(table.creditCardId, table.referenceMonth),
  ],
);

export const categories = pgTable(
  "categories",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").references(() => profiles.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    kind: text("kind").notNull(), // income | expense | transfer | investment
    icon: text("icon").notNull().default("tag"),
    color: text("color").notNull().default("#9BA3B4"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("idx_categories_user").on(table.userId)],
);

export const importBatches = pgTable(
  "import_batches",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    source: text("source").notNull(), // ofx_csv | pluggy
    fileName: text("file_name").notNull(),
    fileHashSha256: text("file_hash_sha256").notNull(),
    importedCount: integer("imported_count").notNull().default(0),
    skippedCount: integer("skipped_count").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("idx_import_batches_user").on(table.userId)],
);

export const transactions = pgTable(
  "transactions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    accountId: uuid("account_id").references(() => accounts.id, { onDelete: "set null" }),
    creditCardId: uuid("credit_card_id").references(() => creditCards.id, {
      onDelete: "set null",
    }),
    invoiceId: uuid("invoice_id").references(() => cardInvoices.id, {
      onDelete: "set null",
    }),
    categoryId: uuid("category_id").references(() => categories.id, {
      onDelete: "set null",
    }),
    type: text("type").notNull(), // income | expense | transfer | invoice_payment
    amountCents: bigint("amount_cents", { mode: "number" }).notNull(),
    description: text("description").notNull(),
    merchantNormalized: text("merchant_normalized").notNull(),
    occurredAt: date("occurred_at").notNull(),
    competenceDate: date("competence_date").notNull(),
    installmentGroupId: uuid("installment_group_id"),
    installmentNumber: integer("installment_number"),
    installmentTotal: integer("installment_total"),
    transferGroupId: uuid("transfer_group_id"),
    status: text("status").notNull().default("posted"), // pending | posted | canceled
    source: text("source").notNull().default("manual"), // manual | ofx_csv | pluggy
    externalId: text("external_id"),
    importBatchId: uuid("import_batch_id").references(() => importBatches.id, {
      onDelete: "set null",
    }),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_transactions_user_occurred").on(table.userId, table.occurredAt),
    index("idx_transactions_user_card").on(table.userId, table.creditCardId),
    check("chk_tx_amount_positive", sql`${table.amountCents} > 0`),
    uniqueIndex("uq_transactions_external")
      .on(table.userId, table.source, table.externalId)
      .where(sql`${table.externalId} is not null`),
  ],
);

export const recurringItems = pgTable(
  "recurring_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    categoryId: uuid("category_id").references(() => categories.id, {
      onDelete: "set null",
    }),
    accountId: uuid("account_id").references(() => accounts.id, { onDelete: "set null" }),
    creditCardId: uuid("credit_card_id").references(() => creditCards.id, {
      onDelete: "set null",
    }),
    expectedAmountCents: bigint("expected_amount_cents", { mode: "number" }).notNull(),
    frequency: text("frequency").notNull().default("monthly"), // weekly | monthly | yearly
    dueDay: integer("due_day").notNull(),
    detectedAutomatically: boolean("detected_automatically").notNull().default(false),
    isSubscription: boolean("is_subscription").notNull().default(true),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("idx_recurring_items_user").on(table.userId)],
);

export const investments = pgTable(
  "investments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    accountId: uuid("account_id").references(() => accounts.id, { onDelete: "set null" }),
    connectionId: uuid("connection_id").references(() => bankConnections.id, {
      onDelete: "set null",
    }),
    assetClass: text("asset_class").notNull(), // fixed_income | fund | stock | fii | etf | crypto | pension | other
    name: text("name").notNull(),
    ticker: text("ticker"),
    institution: text("institution").notNull(),
    quantity: numeric("quantity", { precision: 18, scale: 8 }).notNull().default("1"),
    investedCents: bigint("invested_cents", { mode: "number" }).notNull(),
    currentValueCents: bigint("current_value_cents", { mode: "number" }).notNull(),
    liquidityDays: integer("liquidity_days").notNull().default(0),
    maturityDate: date("maturity_date"),
    indexer: text("indexer"), // CDI | IPCA | PRE | VAR
    externalInvestmentId: text("external_investment_id"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("idx_investments_user").on(table.userId)],
);

export const investmentSnapshots = pgTable(
  "investment_snapshots",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    snapshotDate: date("snapshot_date").notNull(),
    totalInvestedCents: bigint("total_invested_cents", { mode: "number" }).notNull(),
    totalCurrentCents: bigint("total_current_cents", { mode: "number" }).notNull(),
    byClassJson: jsonb("by_class_json").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("uq_investment_snapshot_day").on(table.userId, table.snapshotDate),
  ],
);

export const budgets = pgTable(
  "budgets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
    referenceMonth: text("reference_month").notNull(),
    limitCents: bigint("limit_cents", { mode: "number" }).notNull(),
    alertThresholdPct: integer("alert_threshold_pct").notNull().default(80),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("uq_budget_user_cat_month").on(
      table.userId,
      table.categoryId,
      table.referenceMonth,
    ),
  ],
);

export const goals = pgTable(
  "goals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    kind: text("kind").notNull(), // emergency_fund | purchase | retirement | debt_payoff | custom
    targetCents: bigint("target_cents", { mode: "number" }).notNull(),
    currentCents: bigint("current_cents", { mode: "number" }).notNull().default(0),
    targetDate: date("target_date"),
    linkedInvestmentIds: jsonb("linked_investment_ids").notNull().default([]),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("idx_goals_user").on(table.userId)],
);

export const insights = pgTable(
  "insights",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(), // duplicate_charge | forgotten_subscription | spending_spike | high_invoice | upcoming_bill | budget_exceeded | high_installment_load
    severity: text("severity").notNull(), // info | warning | critical
    title: text("title").notNull(),
    summary: text("summary").notNull(),
    payloadJson: jsonb("payload_json").notNull().default({}),
    fingerprint: text("fingerprint").notNull(),
    status: text("status").notNull().default("unread"), // unread | read | dismissed | resolved
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("uq_insights_fingerprint").on(table.userId, table.fingerprint)],
);

export const chatSessions = pgTable(
  "chat_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    title: text("title").notNull().default("Nova conversa"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("idx_chat_sessions_user").on(table.userId)],
);

export const chatMessages = pgTable(
  "chat_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => chatSessions.id, { onDelete: "cascade" }),
    role: text("role").notNull(), // user | assistant
    content: text("content").notNull(),
    richCardsJson: jsonb("rich_cards_json"),
    toolsUsedJson: jsonb("tools_used_json"),
    provider: text("provider"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("idx_chat_messages_session").on(table.sessionId)],
);

export const webhookEvents = pgTable(
  "webhook_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    provider: text("provider").notNull(),
    eventId: text("event_id").notNull(),
    payloadHash: text("payload_hash").notNull(),
    processedAt: timestamp("processed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("uq_webhook_provider_event").on(table.provider, table.eventId)],
);

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").references(() => profiles.id, { onDelete: "set null" }),
    action: text("action").notNull(),
    entity: text("entity").notNull(),
    entityId: text("entity_id"),
    metadataJson: jsonb("metadata_json").notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("idx_audit_logs_user").on(table.userId)],
);
