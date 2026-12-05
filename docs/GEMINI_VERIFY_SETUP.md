# Verificação de fotos (dieta / água / treino / hábitos) com Gemini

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

## Travas do Worker

Definidas em `workers/gemini-verify/wrangler.toml` e `src/index.js`:

- **Origem (CORS):** só responde a navegadores vindos de `ALLOWED_ORIGINS` (Pages, Capacitor/APK, localhost de teste). Sem `Origin` ou origem desconhecida → `403`. Para publicar o app em outro domínio, adicione-o em `ALLOWED_ORIGINS` e rode `npx wrangler deploy`.
- **Tamanho:** corpo acima de 2 MB → `413`.
- **Frequência:** 20 verificações por minuto por IP (`RATE_LIMITER`) → `429`.

Limite honesto: o CORS só impede *outros sites* de usar o Worker no navegador. Quem chamar direto (curl) pode forjar o cabeçalho `Origin`; o freio real contra abuso é o limite por IP e o tamanho máximo. Para proteção forte seria preciso login de usuário no app.

Teste local das travas: `npx wrangler dev --local --port 8799` e, em outro terminal, `node verify-worker-guards.mjs`.

## Fluxo

1. Carta de dieta → app monta itens do cardápio da refeição  
2. `POST /api/verify-photo` `{ mode: "dieta", photoDataUrl, expectedItems, ... }`  
3. Proxy chama Gemini → aprova/rejeita comparando com a lista  
4. Água: `mode: "agua"` (só valida copo/garrafa)
5. Treino e hábitos com foto (treino, movimento, descanso ativo, check-out, abdominais, aula): `mode: "atividade"` com `activity` (`treino`, `movimento`, `descanso`, `checkout`, `abdominais`, `aula`, `habito`), `challengeTitle`, `description` e `proofHint`. O Gemini aprova só se a foto comprova a atividade e não parece imagem de banco/tela de terceiros.
6. Cartas de confirmação (acordar, sono, jejum) não usam foto: só o botão dentro da janela de 10 minutos.
