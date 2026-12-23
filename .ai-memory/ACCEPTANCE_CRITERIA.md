# ACCEPTANCE_CRITERIA — Financees

## Critérios Principais Verificados Localmente
- [x] `DEV-01` Front-end responsivo desktop + mobile PWA (10 rotas implementadas).
- [x] `DEV-02` / `DEV-03` / `DEV-04` Serviços de domínio validados por Zod + REST API `/api/v1/*`.
- [x] `DEV-05` / `DEV-12` / `DEV-16` Schema Drizzle + `drizzle/0000_initial_schema.sql` com RLS em 100% das tabelas (aguarda execução no novo Supabase).
- [x] `DEV-07` Auth local (`scrypt` + HMAC cookie HttpOnly) + cliente `@supabase/ssr` pronto.
- [x] `DEV-08` Webhook `/api/v1/webhooks/pluggy` com verificação HMAC e idempotência.
- [x] `DEV-09` Middleware protegendo rotas privadas e `/api/v1/*` com `noindex` e `private, no-store`.
- [x] `DEV-11` Rate limiting em auth, chat e importações.
- [x] `DEV-13` `.env.example` sem segredos; `.env.local` e `.financees-local/` bloqueados no `.gitignore`.
- [x] `DEV-20` Isolamento por `userId` validado por `tests/tenant-isolation.test.ts`.
- [x] `UI` Tokens Obsidian Ledger / Porcelain Paper, Modo Privacidade, estados loading/empty/error/no-results, bottom bar mobile ≥ 48px.
- [x] `LEG` Exportação JSON/CSV (portabilidade) e exclusão definitiva de conta; aviso informativo CVM no Copiloto.

## Pendências Externas (Não bloqueiam uso local)
- [ ] Executar `drizzle/0000_initial_schema.sql` no novo projeto Supabase exclusivo do Financees.
- [ ] Configurar `GEMINI_API_KEY` (opcional) e `PLUGGY_*` (opcional) no `.env.local`.
- [ ] Rodar Etapas 04/05/07 (auditoria formal de segurança/conformidade e homologação) antes de deploy público SaaS.
