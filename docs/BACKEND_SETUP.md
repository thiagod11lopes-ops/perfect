# Backend do app (conta, backup, horário do servidor, limite por usuário)

Worker `workers/perfect-api` (Cloudflare Workers + banco D1). Ele cuida de:

| Rota | Função |
|------|--------|
| `GET /api/time` | Horário do servidor. O app corrige o relógio quando o aparelho está com hora errada (> 2 min). |
| `POST /api/auth/email/request` / `verify` | Login por e-mail: código de 6 dígitos (vale 10 min, 5 tentativas, 3 pedidos / 10 min por e-mail). |
| `POST /api/auth/google` | Login com Google (valida o ID token no Google e confere o `aud`). |
| `GET/PUT /api/backup` | Backup do progresso (sem fotos, máx. 1,5 MB) com controle de versão: se outro aparelho salvou antes, devolve 409 e o app pergunta qual versão manter. |
| `DELETE /api/account` | Apaga conta, sessões e backup. |
| `POST /api/verify-photo` | Verificação de foto **com limite diário por usuário** (padrão 80). Repassa ao Worker `perfect-gemini-verify`. |

O app só ativa tudo isso quando o build tem `VITE_API_URL`. Sem ela, funciona como antes (progresso só no aparelho).

## Passo a passo (uma vez)

Pré-requisitos: conta Cloudflare e o Worker `perfect-gemini-verify` já publicado (veja `GEMINI_VERIFY_SETUP.md`).

```bash
cd workers/perfect-api
npx wrangler login
npx wrangler d1 create perfect-db
```

Copie o `database_id` impresso para `wrangler.toml` (bloco `[[d1_databases]]`). Depois:

```bash
npx wrangler d1 execute perfect-db --remote --file=schema.sql
npx wrangler deploy
```

Anote a URL (`https://perfect-api.<conta>.workers.dev`).

### E-mail do código de acesso (Resend)

1. Crie conta em [resend.com](https://resend.com) e gere uma API key.
2. `npx wrangler secret put RESEND_API_KEY`
3. (Recomendado) verifique seu domínio no Resend e defina o remetente:
   `npx wrangler secret put MAIL_FROM` → `Desafio do Zero ao Topo <acesso@seudominio.com>`.
   Sem domínio verificado, o Resend só entrega para o e-mail do dono da conta (serve para teste).

### Login com Google (opcional)

1. [Google Cloud Console](https://console.cloud.google.com/apis/credentials) → *Create credentials → OAuth client ID → Web application*.
2. Em *Authorized JavaScript origins* coloque `https://thiagod11lopes-ops.github.io` (e `http://localhost:5173` para testes).
3. `npx wrangler secret put GOOGLE_CLIENT_ID` (o ID de cliente).
4. No app, defina também `VITE_GOOGLE_CLIENT_ID` (mesmo valor — não é segredo).

### Ligar o app

No GitHub (Settings → Secrets and variables → Actions) crie:

| Secret | Valor |
|--------|-------|
| `VITE_API_URL` | URL do `perfect-api` (sem `/` no fim) |
| `VITE_GOOGLE_CLIENT_ID` | (opcional) ID de cliente do Google |

O workflow `deploy-pages.yml` já injeta os dois no build. Para APK/iOS use as mesmas variáveis no build.

### Limites

- `DAILY_VERIFY_LIMIT` (variável do Worker): fotos verificadas por usuário por dia. Cada foto reenviada conta.
- Origens permitidas: `ALLOWED_ORIGINS` em `wrangler.toml` (já inclui Pages, Capacitor e localhost).

## Testar localmente

```bash
# 1) banco local + dois Workers (a API chama o verificador por service binding)
cd workers/perfect-api
npx wrangler d1 execute perfect-db --local --file=schema.sql
cd ..
npx wrangler dev -c perfect-api/wrangler.toml -c gemini-verify/wrangler.toml --local --port 8798 \
  --var DEV_ECHO_CODE:1 --var GOOGLE_CLIENT_ID:test-client \
  --var GOOGLE_TOKENINFO_URL:http://127.0.0.1:8797/tokeninfo --var DAILY_VERIFY_LIMIT:3 \
  --var ALLOWED_ORIGINS:http://localhost:5173,http://localhost:5174

# 2) testes da API
node perfect-api/verify-api.mjs

# 3) app apontando para a API local + teste ponta a ponta
cd ../app
VITE_API_URL=http://127.0.0.1:8798 npm run dev -- --port 5174 --strictPort
node scripts/verify-account.mjs
npx tsx scripts/verify-server-clock.mjs
```

`DEV_ECHO_CODE` devolve o código na resposta **apenas** em teste local — nunca configure no Worker publicado.

## Privacidade

O backup contém o estado do app (perfil, rotina, cartas, moedas), **sem fotos**. Os dados de saúde do perfil vão para o banco do seu projeto Cloudflare — descreva isso na Política de Privacidade (item 6) e ofereça exclusão (`DELETE /api/account`, já ligado em "Mais → Conta").
