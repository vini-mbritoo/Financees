# PROJECT_STATE — Financees

- **Última atualização:** 2026-12-23
- **Etapa V5 atual:** Etapa 03 (Lotes 1 a 6) — implementação local concluída em validação final
- **Stack aprovada:** Next.js 15 App Router + React 19 + TypeScript + Tailwind CSS v4 + PWA + Drizzle ORM + PostgreSQL/Supabase (RLS) + Google Gemini SDK (`@google/genai`) + Recharts + Vitest
- **Identidade visual:** Dark padrão *"Obsidian Ledger"* (`#0A0B0D`, `#121418`, Emerald `#34D399`, Champagne AI `#D4B475`) + Light *"Porcelain Paper"* + Modo Privacidade (`R$ •••••`)
- **Modo de persistência atual:** Modo local funcional (`.financees-local/store.json`, gitignored) com `FINANCEES_ALLOW_LOCAL_MODE=true`. **Projeto Supabase do FITOOD não foi tocado.**
- **Pendente do usuário (ao acordar):**
  - Criar um **novo projeto Supabase dedicado ao Financees** e rodar `drizzle/0000_initial_schema.sql`.
  - Opcional: adicionar `GEMINI_API_KEY` (Copiloto LLM) e credenciais `PLUGGY_*` (Open Finance) no `.env.local`.
