# App nativo (Android e iOS) com Capacitor

O projeto nativo **já está gerado** em `app/android` e `app/ios` (Capacitor 9, `appId: br.com.zeroaotopo`).
O app abre o mesmo site (build de `dist`, base `/`) dentro de um WebView e ganha notificações **locais**
(lembretes das cartas funcionam com o app fechado — ver `docs/NOTIFICACOES.md`).

## O que foi verificado nesta máquina
- `npx cap add android` / `npx cap add ios` / `npx cap sync` rodam sem erro; `npx cap doctor` diz "Android looking great".
- `app/scripts/verify-mobile-project.mjs` confere configuração, permissões e ícones (roda no CI).
- O canal nativo de lembretes foi testado com um plugin simulado (`verify-privacy-data.mjs`).

## O que NÃO foi possível verificar aqui (precisa de você)
- **Compilar o APK/AAB**: esta máquina tem JDK, mas não tem Android SDK/Android Studio.
- **Compilar o iOS**: exige um Mac com Xcode e conta Apple Developer (US$ 99/ano).
- Testar câmera, notificações e jogos embutidos em **aparelho real**.

## Android (Windows/Mac/Linux)
1. Instale o [Android Studio](https://developer.android.com/studio) (traz o SDK).
2. Em `app/`: `npm ci` e depois `npm run mobile:android` (faz o build web, `cap sync` e abre o Android Studio).
3. Para ligar o app ao Firebase (conta, backup, verificação), crie `app/.env.production.local` **antes** do build (valores públicos; veja `docs/FIREBASE_SETUP.md`):
   ```
   VITE_FIREBASE_API_KEY=AIzaSyDf0blYAZVUeE2hoCMgk-n20xE-OTPV0qE
   VITE_FIREBASE_AUTH_DOMAIN=zero-ao-topo-app.firebaseapp.com
   VITE_FIREBASE_PROJECT_ID=zero-ao-topo-app
   VITE_FIREBASE_APP_ID=1:898488524362:web:19b1a1933a81c355a710b3
   VITE_FIREBASE_MESSAGING_SENDER_ID=898488524362
   ```
4. No Android Studio: *Build → Generate Signed Bundle / APK* (para a Play Store use **AAB** e uma chave de assinatura sua; guarde o `.jks`).
5. Teste em um aparelho real: foto (câmera), lembretes (permissão de notificação no Android 13+), login por e-mail e senha e pelo Google (Android; no iOS o botão do Google fica oculto até configurar o `GoogleService-Info.plist`).
6. As Functions já aceitam as origens do app: `https://localhost` e `capacitor://localhost` (`ALLOWED_ORIGINS`).

Ícones: `node scripts/generate-android-icons.mjs` (em `app/`) refaz os ícones a partir de `public/icons/`.

## iOS (precisa de um Mac)
1. Em `app/`: `npm ci`, depois `npm run mobile:ios` (abre o Xcode). Capacitor 9 usa Swift Package Manager (sem CocoaPods).
2. Em *Signing & Capabilities* escolha o seu Team e confirme o Bundle Identifier.
3. `Info.plist` já traz os textos de câmera e notificações (sem galeria: as provas só usam a câmera ao vivo) (exigidos pela Apple).
4. Gere o ícone (1024×1024) em `ios/App/App/Assets.xcassets/AppIcon.appiconset` (o atual é o padrão do Capacitor).
5. Teste em iPhone real e envie pelo TestFlight.

## Pontos para a revisão das lojas
- **Política de Privacidade pública (URL)**: use a página `/privacidade` do site publicado — mas o texto atual é **minuta** e precisa de revisão jurídica.
- **Saúde/bem-estar**: Apple e Google pedem declaração de dados coletados (fotos, peso, e-mail). Ver `data/legal.ts`.
- **Idade**: o app exige 18+ e faz triagem de saúde; a classificação indicativa deve refletir isso.
- **Exclusão de conta**: já existe dentro do app (Mais → Privacidade e dados). A Google Play também pede um link web para pedir a exclusão.
- Sempre que mudar o código web: `npm run mobile:sync` antes de gerar um novo build.
