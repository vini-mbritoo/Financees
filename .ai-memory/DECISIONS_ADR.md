# DECISIONS_ADR — Financees

- **ADR-01 (Dinheiro em centavos inteiros):** Todos os valores monetários são armazenados e calculados como inteiros em centavos (`bigint` no PostgreSQL), evitando erros de ponto flutuante.
- **ADR-02 (Multi-tenancy + RLS desde o dia 1):** Todas as tabelas de domínio têm `user_id NOT NULL` + políticas RLS `auth.uid() = user_id` e validação explícita de `userId` em cada método de repositório.
- **ADR-03 (Projeto Supabase dedicado):** Não compartilhar projeto Supabase com o app FITOOD, preservando isolamento de `auth.users`, RLS, migrations e backups.
- **ADR-04 (Copiloto IA somente leitura):** 8 ferramentas determinísticas (`getNetWorthSummary`, `getMonthlyCashflow`, `getSpendingByCategory`, `getCreditCardsAndFutureInvoices`, `getInvestmentsSummary`, `getRecurringAndSubscriptions`, `getActiveInsights`, `simulateInstallmentImpact`). Conteúdo bancário delimitado com `<untrusted_financial_data>`.
- **ADR-05 (Ingestão híbrida):** Manual + Importação OFX/CSV com deduplicação idempotente + Adapter Open Finance Brasil (Pluggy) com webhook HMAC.
- **ADR-06 (Fail-closed em produção):** Em `NODE_ENV=production`, modo local só roda se `FINANCEES_ALLOW_LOCAL_MODE=true` explicitamente.
