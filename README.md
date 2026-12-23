# Financees

App de finanças pessoais e controle patrimonial inspirado na experiência conversacional do **Pierre**: visão consolidada de contas, cartões de crédito com projeção de faturas parceladas, investimentos e fundos, orçamentos, metas/reserva de emergência, assinaturas recorrentes, importação OFX/CSV com deduplicação, arquitetura pronta para Open Finance Brasil (Pluggy) e Copiloto IA.

## Como rodar localmente (agora mesmo)

1. Instale as dependências (já instaladas neste ambiente):
   ```powershell
   npm.cmd install
   ```
2. Garanta que `.env.local` exista com `FINANCEES_ALLOW_LOCAL_MODE=true` e `FINANCEES_SESSION_SECRET` (um arquivo `.env.local` com chave aleatória já foi gerado localmente e é ignorado pelo Git).
3. Inicie o servidor de desenvolvimento:
   ```powershell
   npm.cmd run dev
   ```
4. Abra `http://localhost:3000`, crie sua conta local e, se quiser testar tudo rapidamente, clique em **"Carregar dados de exemplo"** no painel inicial.

> No Windows PowerShell 5.1, use `npm.cmd` e `npx.cmd` caso a Execution Policy bloqueie `npm.ps1`.

## Como conectar seu NOVO projeto Supabase (separado do FITOOD)

Por segurança, isolamento de usuários (`auth.users`), RLS, backups e futura evolução para SaaS, **não reutilize o projeto Supabase do app FITOOD**.

1. Crie um **novo projeto gratuito** no painel do Supabase (ex.: `financees-prod`).
2. No **SQL Editor** do novo projeto, cole e execute o arquivo [`drizzle/0000_initial_schema.sql`](./drizzle/0000_initial_schema.sql). Ele cria todas as tabelas e habilita **Row Level Security (RLS)** em 100% delas.
3. No `.env.local`, preencha (nunca faça commit nem envie chaves no chat):
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `DATABASE_URL` (connection string do PostgreSQL do novo projeto)
   - `FINANCEES_ALLOW_LOCAL_MODE=false`
4. Reinicie o app: o Financees troca automaticamente do armazenamento local (`.financees-local/store.json`) para **Supabase Auth + PostgreSQL (Drizzle)**.

## Integrações Opcionais

- **Copiloto IA com Google Gemini:** defina `GEMINI_API_KEY` (e opcionalmente `GEMINI_MODEL`, padrão `gemini-2.5-flash`) no `.env.local`. Sem a chave, o Copiloto continua funcionando via motor analítico local usando as mesmas 8 ferramentas somente leitura sobre os seus dados reais.
- **Open Finance Brasil (Pluggy):** defina `PLUGGY_CLIENT_ID`, `PLUGGY_CLIENT_SECRET` e `PLUGGY_WEBHOOK_SECRET` no `.env.local`. Sem essas chaves, use a importação gratuita `.OFX` / `.CSV` na tela **Conexões & OFX**.

## Scripts Úteis

- `npm.cmd run test` — Testes automatizados (Vitest)
- `npx.cmd tsc --noEmit` — Verificação estrita de tipos TypeScript
- `npm.cmd run lint` — Verificação ESLint
- `npm.cmd run build` — Build de produção Next.js
- `npm.cmd run start` — Servidor de produção local

## Segurança e LGPD

- Valores monetários armazenados estritamente em **centavos inteiros** (nunca `float`).
- Isolamento por usuário (`user_id`) em todas as operações de repositório e políticas RLS no PostgreSQL.
- Senhas locais protegidas com `scrypt` + salt + `timingSafeEqual`; cookies `HttpOnly` assinados com HMAC-SHA256.
- Nunca coletamos nem armazenamos senhas bancárias.
- Exportação completa (`JSON`/`CSV`) e exclusão definitiva de conta disponíveis em **Configurações**.
- O Copiloto IA entrega análises informativas e **não constitui recomendação de investimento (CVM)**.
