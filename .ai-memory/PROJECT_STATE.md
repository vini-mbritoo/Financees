# PROJECT_STATE — Financees

- **Última atualização:** 2026-12-23
- **Etapa V5 atual:** Etapa 03 (Lotes 1 a 6) — implementação local concluída em validação final
- **Stack aprovada:** Next.js 15 App Router + React 19 + TypeScript + Tailwind CSS v4 + PWA + Drizzle ORM + PostgreSQL/Supabase (RLS) + Google Gemini SDK (`@google/genai`) + Recharts + Vitest
- **Identidade visual:** Dark padrão *"Obsidian Ledger"* (`#0A0B0D`, `#121418`, Emerald `#34D399`, Champagne AI `#D4B475`) + Light *"Porcelain Paper"* + Modo Privacidade (`R$ •••••`)
- **Modo de persistência atual:** Projeto Supabase dedicado **`Financees`** (`elindlqoizamiltfrgws`, `sa-east-1`, Postgres 17) criado e migration inicial + RLS (`drizzle/0000_initial_schema.sql`) **aplicada** com sucesso. **Projeto Supabase do FITOOD (`fixhhlyczgeaocgbdrdw`) não foi tocado.** `.env.local` preenchido com URL e publishable key públicas do Financees; aguarda o usuário colar localmente `DATABASE_URL` e `GEMINI_API_KEY`.
- **Pendente do usuário:**
  - Colar `DATABASE_URL` (Session Pooler do projeto `Financees`) e `GEMINI_API_KEY` (Google AI Studio) em `.env.local`, depois mudar `FINANCEES_ALLOW_LOCAL_MODE=false`.
  - Opcional: credenciais `PLUGGY_*` (Open Finance) quando desejar.
