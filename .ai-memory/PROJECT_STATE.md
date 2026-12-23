# PROJECT_STATE — Financees

- **Última atualização:** 2026-12-23
- **Etapa V5 atual:** Etapa 03 (Lotes 1 a 6) — implementação local concluída em validação final
- **Stack aprovada:** Next.js 15 App Router + React 19 + TypeScript + Tailwind CSS v4 + PWA + Drizzle ORM + PostgreSQL/Supabase (RLS) + Google Gemini SDK (`@google/genai`) + Recharts + Vitest
- **Identidade visual:** Dark padrão *"Obsidian Ledger"* (`#0A0B0D`, `#121418`, Emerald `#34D399`, Champagne AI `#D4B475`) + Light *"Porcelain Paper"* + Modo Privacidade (`R$ •••••`)
- **Repositório GitHub:** `https://github.com/vini-mbritoo/Financees` (branch `main`, código sem comentários)
- **Produção Vercel:** `https://financees-six.vercel.app` (projeto `financees`, `prj_Mqjx7LZNrl0XpHMw6TV6bLz5SDtL`, deploy `dpl_2SvpTJCvop4iyRRidHdWRmehWhkb` — `READY`)
- **Modo de persistência atual:** Projeto Supabase dedicado **`Financees`** (`elindlqoizamiltfrgws`, `sa-east-1`, Postgres 17) com migration inicial + RLS em 18 tabelas e callback `/auth/callback` ativo. **Projeto Supabase do FITOOD (`fixhhlyczgeaocgbdrdw`) não foi tocado.**
- **Pendente do usuário (1 minuto no painel Supabase `Financees`):**
  - Em **Authentication → URL Configuration**: definir **Site URL** = `https://financees-six.vercel.app` e adicionar em **Redirect URLs**: `https://financees-six.vercel.app/auth/callback` e `http://localhost:3000/auth/callback`.
  - Opcional: credenciais `PLUGGY_*` (Open Finance) e auditoria formal `SEC`/`LEG` (Etapas 04/05/07) antes de divulgar como SaaS público.
