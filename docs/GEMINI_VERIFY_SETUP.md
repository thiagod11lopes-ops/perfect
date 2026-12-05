# Verificação de fotos (dieta / água) com Gemini

A chave **nunca** vai no APK, PWA, iOS ou GitHub Pages.  
O app chama um proxy; a chave fica só no servidor.

## Local (Vite)

1. Em `app/.env`:
   ```
   GEMINI_API_KEY=sua_chave
   ```
2. `npm run dev` — o middleware `POST /api/verify-photo` usa a chave.

## Produção (Pages + APK + PWA + iOS)

### 1. Cloudflare Worker

```bash
cd workers/gemini-verify
npx wrangler login
npx wrangler deploy
npx wrangler secret put GEMINI_API_KEY
```

Anote a URL, ex.: `https://perfect-gemini-verify.<conta>.workers.dev`

### 2. Secrets no GitHub (Settings → Secrets → Actions)

| Secret | Uso |
|--------|-----|
| `GEMINI_API_KEY` | Chave Google AI Studio |
| `CLOUDFLARE_API_TOKEN` | Deploy automático do Worker ([criar token](https://dash.cloudflare.com/profile/api-tokens) → template **Edit Cloudflare Workers**) |
| `CLOUDFLARE_ACCOUNT_ID` | Conta Cloudflare (Workers & Pages → Overview → Account ID) |
| `VITE_GEMINI_PROXY_URL` | URL do Worker (sem `/` no final) |

Sem `CLOUDFLARE_API_TOKEN` / `CLOUDFLARE_ACCOUNT_ID`, o workflow **não falha** (só avisa e pula o redeploy). O Worker já publicado por `wrangler deploy` local continua válido.

Workflows:
- `deploy-gemini-worker.yml` — publica o Worker
- `deploy-pages.yml` — build do Pages com `VITE_GEMINI_PROXY_URL`

### 3. Build APK / PWA / iOS

Use a **mesma** URL do Worker:

```bash
VITE_GEMINI_PROXY_URL=https://perfect-gemini-verify.<conta>.workers.dev npm run build
```

(ou equivalente no Capacitor / pipeline do store)

## Fluxo

1. Carta de dieta → app monta itens do cardápio da refeição  
2. `POST /api/verify-photo` `{ mode: "dieta", photoDataUrl, expectedItems, ... }`  
3. Proxy chama Gemini → aprova/rejeita comparando com a lista  
4. Água: `mode: "agua"` (só valida copo/garrafa)
