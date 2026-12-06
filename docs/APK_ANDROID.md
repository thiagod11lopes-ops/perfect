# App instalável e APK

## O que já está pronto (verificado)

O app é um **PWA**: `app/public/manifest.webmanifest`, ícones em `app/public/icons/`, service worker `app/public/sw.js` (registrado só em produção por `app/src/pwa.ts`).
Verificação automática: `app/scripts/verify-pwa.mjs` (manifest, ícones, SW ativo e abertura offline sob `/perfect/`).

Instalar sem APK (já funciona no Pages):
- **Android (Chrome):** menu ⋮ → *Instalar app* / *Adicionar à tela inicial*.
- **iPhone (Safari):** Compartilhar → *Adicionar à Tela de Início*.

Para regerar os ícones a partir de `app/public/logo.png`: `node scripts/generate-pwa-icons.mjs` (em `app/`).

## Gerar o APK (NÃO testado nesta máquina)

Esta máquina tem JDK 21, mas **não tem Android SDK**, então o APK não foi compilado aqui. Caminhos possíveis:

### Opção A — PWABuilder (mais simples)
1. Abra <https://www.pwabuilder.com> e informe `https://thiagod11lopes-ops.github.io/perfect/`.
2. Em *Package for stores* → Android, baixe o pacote e gere o APK/AAB.
3. Para o app abrir sem barra do navegador (TWA), publique o arquivo `assetlinks.json` em `/.well-known/` do domínio informado pelo PWABuilder. Em GitHub Pages de projeto (`/perfect/`) isso exige domínio próprio; sem isso o app abre com barra de endereço.

### Opção B — Capacitor (app com WebView próprio) — **projeto já gerado**

> O projeto pp/android e pp/ios já existe no repositório. Siga **docs/MOBILE_BUILD.md** (o passo a passo abaixo é o histórico de como foi criado).

Com Android Studio instalado (inclui o SDK):

```bash
cd app
npm i @capacitor/core @capacitor/cli @capacitor/android
npx cap init "Desafio do Zero ao Topo" br.com.zeroaotopo --web-dir dist
# build SEM o modo ghpages (base "/"), apontando para o Worker:
VITE_GEMINI_PROXY_URL=https://perfect-gemini-verify.thiagod11lopes.workers.dev npm run build
npx cap add android
npx cap sync
npx cap open android   # Build > Build APK(s)
```

Pontos de atenção (conferir no aparelho real):
- Adicionar `<uses-permission android:name="android.permission.CAMERA" />` em `android/app/src/main/AndroidManifest.xml` para o botão de foto (`<input capture>`).
- O Worker já aceita as origens do Capacitor (`https://localhost` e `capacitor://localhost`) em `ALLOWED_ORIGINS`.
- Os jogos embutidos em `public/games` usam caminhos `/games/...`, que funcionam com base `/` (build sem `--mode ghpages`).
