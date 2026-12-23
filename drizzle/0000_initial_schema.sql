-- Financees — Migration Inicial PostgreSQL + Row Level Security (RLS)
-- IMPORTANTE: Execute este SQL SOMENTE em um NOVO projeto Supabase dedicado ao Financees.
-- NÃO execute no projeto Supabase do app FITOOD.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Profiles (espelha auth.users do Supabase)
CREATE TABLE IF NOT EXISTS profiles (
  id uuid PRIMARY KEY,
  email text NOT NULL,
  full_name text NOT NULL,
  currency text NOT NULL DEFAULT 'BRL',
  privacy_consent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Bank Connections (Manual, OFX/CSV, Pluggy Open Finance)
CREATE TABLE IF NOT EXISTS bank_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  provider text NOT NULL CHECK (provider IN ('manual', 'ofx_csv', 'pluggy')),
  institution_name text NOT NULL,
  external_item_id text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'updating', 'login_error', 'revoked')),
  consent_expires_at timestamptz,
  last_synced_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_bank_connections_user ON bank_connections(user_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_bank_connections_external
  ON bank_connections(user_id, provider, external_item_id)
  WHERE external_item_id IS NOT NULL;

-- 3. Accounts
CREATE TABLE IF NOT EXISTS accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  connection_id uuid REFERENCES bank_connections(id) ON DELETE SET NULL,
  name text NOT NULL,
  institution text NOT NULL,
  type text NOT NULL CHECK (type IN ('checking', 'savings', 'wallet', 'brokerage')),
  balance_cents bigint NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'BRL',
  include_in_net_worth boolean NOT NULL DEFAULT true,
  color text NOT NULL DEFAULT '#34D399',
  external_account_id text,
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_accounts_user ON accounts(user_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_accounts_external
  ON accounts(user_id, external_account_id)
  WHERE external_account_id IS NOT NULL;

-- 4. Credit Cards
CREATE TABLE IF NOT EXISTS credit_cards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  connection_id uuid REFERENCES bank_connections(id) ON DELETE SET NULL,
  name text NOT NULL,
  institution text NOT NULL,
  brand text NOT NULL DEFAULT 'Mastercard',
  last4 text NOT NULL DEFAULT '0000',
  limit_cents bigint NOT NULL CHECK (limit_cents >= 0),
  closing_day integer NOT NULL CHECK (closing_day BETWEEN 1 AND 31),
  due_day integer NOT NULL CHECK (due_day BETWEEN 1 AND 31),
  color text NOT NULL DEFAULT '#34D399',
  default_account_id uuid REFERENCES accounts(id) ON DELETE SET NULL,
  external_card_id text,
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_credit_cards_user ON credit_cards(user_id);

-- 5. Card Invoices
CREATE TABLE IF NOT EXISTS card_invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  credit_card_id uuid NOT NULL REFERENCES credit_cards(id) ON DELETE CASCADE,
  reference_month text NOT NULL,
  closing_date date NOT NULL,
  due_date date NOT NULL,
  total_cents bigint NOT NULL DEFAULT 0,
  paid_cents bigint NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed', 'paid', 'partial', 'overdue')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_card_invoices_user_month ON card_invoices(user_id, reference_month);
CREATE UNIQUE INDEX IF NOT EXISTS uq_card_invoice_month ON card_invoices(credit_card_id, reference_month);

-- 6. Categories (user_id NULL = categoria padrão do sistema)
CREATE TABLE IF NOT EXISTS categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES profiles(id) ON DELETE CASCADE,
  name text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('income', 'expense', 'transfer', 'investment')),
  icon text NOT NULL DEFAULT 'tag',
  color text NOT NULL DEFAULT '#9BA3B4',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_categories_user ON categories(user_id);

-- 7. Import Batches
CREATE TABLE IF NOT EXISTS import_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  source text NOT NULL CHECK (source IN ('ofx_csv', 'pluggy')),
  file_name text NOT NULL,
  file_hash_sha256 text NOT NULL,
  imported_count integer NOT NULL DEFAULT 0,
  skipped_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_import_batches_user ON import_batches(user_id);

-- 8. Transactions
CREATE TABLE IF NOT EXISTS transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  account_id uuid REFERENCES accounts(id) ON DELETE SET NULL,
  credit_card_id uuid REFERENCES credit_cards(id) ON DELETE SET NULL,
  invoice_id uuid REFERENCES card_invoices(id) ON DELETE SET NULL,
  category_id uuid REFERENCES categories(id) ON DELETE SET NULL,
  type text NOT NULL CHECK (type IN ('income', 'expense', 'transfer', 'invoice_payment')),
  amount_cents bigint NOT NULL CHECK (amount_cents > 0),
  description text NOT NULL,
  merchant_normalized text NOT NULL,
  occurred_at date NOT NULL,
  competence_date date NOT NULL,
  installment_group_id uuid,
  installment_number integer,
  installment_total integer,
  transfer_group_id uuid,
  status text NOT NULL DEFAULT 'posted' CHECK (status IN ('pending', 'posted', 'canceled')),
  source text NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'ofx_csv', 'pluggy')),
  external_id text,
  import_batch_id uuid REFERENCES import_batches(id) ON DELETE SET NULL,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_transactions_user_occurred ON transactions(user_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_user_card ON transactions(user_id, credit_card_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_transactions_external
  ON transactions(user_id, source, external_id)
  WHERE external_id IS NOT NULL;

-- 9. Recurring Items & Subscriptions
CREATE TABLE IF NOT EXISTS recurring_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  name text NOT NULL,
  category_id uuid REFERENCES categories(id) ON DELETE SET NULL,
  account_id uuid REFERENCES accounts(id) ON DELETE SET NULL,
  credit_card_id uuid REFERENCES credit_cards(id) ON DELETE SET NULL,
  expected_amount_cents bigint NOT NULL CHECK (expected_amount_cents > 0),
  frequency text NOT NULL DEFAULT 'monthly' CHECK (frequency IN ('weekly', 'monthly', 'yearly')),
  due_day integer NOT NULL CHECK (due_day BETWEEN 1 AND 31),
  detected_automatically boolean NOT NULL DEFAULT false,
  is_subscription boolean NOT NULL DEFAULT true,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_recurring_items_user ON recurring_items(user_id);

-- 10. Investments & Funds
CREATE TABLE IF NOT EXISTS investments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  account_id uuid REFERENCES accounts(id) ON DELETE SET NULL,
  connection_id uuid REFERENCES bank_connections(id) ON DELETE SET NULL,
  asset_class text NOT NULL CHECK (asset_class IN ('fixed_income', 'fund', 'stock', 'fii', 'etf', 'crypto', 'pension', 'other')),
  name text NOT NULL,
  ticker text,
  institution text NOT NULL,
  quantity numeric(18,8) NOT NULL DEFAULT 1,
  invested_cents bigint NOT NULL CHECK (invested_cents >= 0),
  current_value_cents bigint NOT NULL CHECK (current_value_cents >= 0),
  liquidity_days integer NOT NULL DEFAULT 0,
  maturity_date date,
  indexer text CHECK (indexer IN ('CDI', 'IPCA', 'PRE', 'VAR') OR indexer IS NULL),
  external_investment_id text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_investments_user ON investments(user_id);

-- 11. Investment Snapshots
CREATE TABLE IF NOT EXISTS investment_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  snapshot_date date NOT NULL,
  total_invested_cents bigint NOT NULL,
  total_current_cents bigint NOT NULL,
  by_class_json jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_investment_snapshot_day ON investment_snapshots(user_id, snapshot_date);

-- 12. Budgets
CREATE TABLE IF NOT EXISTS budgets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  category_id uuid NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  reference_month text NOT NULL,
  limit_cents bigint NOT NULL CHECK (limit_cents > 0),
  alert_threshold_pct integer NOT NULL DEFAULT 80 CHECK (alert_threshold_pct BETWEEN 1 AND 100),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_budget_user_cat_month ON budgets(user_id, category_id, reference_month);

-- 13. Goals
CREATE TABLE IF NOT EXISTS goals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  name text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('emergency_fund', 'purchase', 'retirement', 'debt_payoff', 'custom')),
  target_cents bigint NOT NULL CHECK (target_cents > 0),
  current_cents bigint NOT NULL DEFAULT 0 CHECK (current_cents >= 0),
  target_date date,
  linked_investment_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_goals_user ON goals(user_id);

-- 14. Insights (Alertas Proativos estilo Pierre)
CREATE TABLE IF NOT EXISTS insights (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  kind text NOT NULL,
  severity text NOT NULL CHECK (severity IN ('info', 'warning', 'critical')),
  title text NOT NULL,
  summary text NOT NULL,
  payload_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  fingerprint text NOT NULL,
  status text NOT NULL DEFAULT 'unread' CHECK (status IN ('unread', 'read', 'dismissed', 'resolved')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_insights_fingerprint ON insights(user_id, fingerprint);

-- 15. Chat Sessions & Messages (Copiloto IA)
CREATE TABLE IF NOT EXISTS chat_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  title text NOT NULL DEFAULT 'Nova conversa',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_chat_sessions_user ON chat_sessions(user_id);

CREATE TABLE IF NOT EXISTS chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  session_id uuid NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user', 'assistant')),
  content text NOT NULL,
  rich_cards_json jsonb,
  tools_used_json jsonb,
  provider text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_chat_messages_session ON chat_messages(session_id);

-- 16. Webhook Events (idempotência server-side)
CREATE TABLE IF NOT EXISTS webhook_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider text NOT NULL,
  event_id text NOT NULL,
  payload_hash text NOT NULL,
  processed_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_webhook_provider_event ON webhook_events(provider, event_id);

-- 17. Audit Logs
CREATE TABLE IF NOT EXISTS audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES profiles(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity text NOT NULL,
  entity_id text,
  metadata_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_audit_logs_user ON audit_logs(user_id);

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) — Isolamento estrito por usuário (auth.uid())
-- ============================================================================
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY profiles_self_select ON profiles FOR SELECT USING (auth.uid() = id);
CREATE POLICY profiles_self_insert ON profiles FOR INSERT WITH CHECK (auth.uid() = id);
CREATE POLICY profiles_self_update ON profiles FOR UPDATE USING (auth.uid() = id) WITH CHECK (auth.uid() = id);
CREATE POLICY profiles_self_delete ON profiles FOR DELETE USING (auth.uid() = id);

DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'bank_connections',
    'accounts',
    'credit_cards',
    'card_invoices',
    'import_batches',
    'transactions',
    'recurring_items',
    'investments',
    'investment_snapshots',
    'budgets',
    'goals',
    'insights',
    'chat_sessions',
    'chat_messages'
  ]
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS %I_owner_all ON %I;', tbl, tbl);
    EXECUTE format(
      'CREATE POLICY %I_owner_all ON %I FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);',
      tbl, tbl
    );
  END LOOP;
END $$;

ALTER TABLE categories ENABLE ROW LEVEL SECURITY;
CREATE POLICY categories_read ON categories FOR SELECT USING (user_id IS NULL OR auth.uid() = user_id);
CREATE POLICY categories_write ON categories FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY categories_update ON categories FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY categories_delete ON categories FOR DELETE USING (auth.uid() = user_id);

-- webhook_events e audit_logs: sem acesso direto ao cliente; apenas service_role/backend
ALTER TABLE webhook_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY audit_logs_read_own ON audit_logs FOR SELECT USING (auth.uid() = user_id);

-- Categorias padrão do sistema (idempotente)
INSERT INTO categories (id, user_id, name, kind, icon, color) VALUES
  ('10000000-0000-4000-8000-000000000001', NULL, 'Salário', 'income', 'briefcase', '#34D399'),
  ('10000000-0000-4000-8000-000000000002', NULL, 'Freelance / Extra', 'income', 'sparkles', '#2DD4BF'),
  ('10000000-0000-4000-8000-000000000003', NULL, 'Rendimentos', 'income', 'trending-up', '#D4B475'),
  ('10000000-0000-4000-8000-000000000010', NULL, 'Alimentação', 'expense', 'utensils', '#F59E0B'),
  ('10000000-0000-4000-8000-000000000011', NULL, 'Mercado', 'expense', 'shopping-cart', '#FB923C'),
  ('10000000-0000-4000-8000-000000000012', NULL, 'Moradia', 'expense', 'home', '#60A5FA'),
  ('10000000-0000-4000-8000-000000000013', NULL, 'Transporte', 'expense', 'car', '#38BDF8'),
  ('10000000-0000-4000-8000-000000000014', NULL, 'Saúde', 'expense', 'heart-pulse', '#F87171'),
  ('10000000-0000-4000-8000-000000000015', NULL, 'Assinaturas', 'expense', 'repeat', '#D4B475'),
  ('10000000-0000-4000-8000-000000000016', NULL, 'Lazer', 'expense', 'gamepad-2', '#A3E635'),
  ('10000000-0000-4000-8000-000000000017', NULL, 'Educação', 'expense', 'graduation-cap', '#818CF8'),
  ('10000000-0000-4000-8000-000000000018', NULL, 'Compras', 'expense', 'shopping-bag', '#F472B6'),
  ('10000000-0000-4000-8000-000000000019', NULL, 'Outros', 'expense', 'tag', '#9BA3B4'),
  ('10000000-0000-4000-8000-000000000020', NULL, 'Transferência', 'transfer', 'arrow-left-right', '#9BA3B4'),
  ('10000000-0000-4000-8000-000000000021', NULL, 'Pagamento de Fatura', 'transfer', 'credit-card', '#60A5FA'),
  ('10000000-0000-4000-8000-000000000022', NULL, 'Investimentos', 'investment', 'piggy-bank', '#34D399')
ON CONFLICT (id) DO NOTHING;
