# BACKLOG_AND_ISSUES — Financees

## Concluído nesta sessão
- Lote 1: Fundação Next.js 15 + Tailwind v4 + Design System + Schema Drizzle/RLS + Auth Dual + Repo Dual.
- Lote 2: Contas, categorias, lançamentos (receita/despesa/transferência) e Dashboard consolidado.
- Lote 3: Cartões de crédito, motor de fechamento/vencimento, compras parceladas futuras e pagamento de fatura.
- Lote 4: Investimentos/fundos (alocação Recharts + rentabilidade + snapshots), Orçamentos, Metas/Reserva e Assinaturas.
- Lote 5: Importador OFX/CSV com preview e deduplicação + Adapter Pluggy Open Finance + Webhook HMAC.
- Lote 6: Motor de Insights estilo Pierre (duplicidades, assinaturas, picos, orçamentos, parcelas, vencimentos) + Copiloto Chat IA com 8 tools somente leitura.

## Próximos passos (Pós-MVP / SaaS)
- Conectar novo projeto Supabase dedicado (sem tocar no FITOOD).
- Adicionar edição inline de transações/cartões/ativos e gráficos de evolução mensal do patrimônio.
- Migrar rate limiter in-memory para Redis/Upstash ao escalar SaaS em serverless.
- Cobrança SaaS (Stripe/AbacatePay) e planos free/pro quando for abrir ao público.
- Cotações automáticas B3/CDI/fundos.
