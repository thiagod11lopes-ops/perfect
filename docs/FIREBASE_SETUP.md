# Backend no Firebase (conta, backup e verificação de fotos)

Todo o backend roda no projeto Firebase **`zero-ao-topo-app`** (sem Cloudflare):

| Parte | Serviço | Plano necessário |
|-------|---------|------------------|
| Login com e-mail e senha, Google e "esqueci a senha" | Firebase Authentication | Spark (grátis) |
| Backup/restauração do progresso, conflito entre aparelhos | Firestore (`users/{uid}/backup/current`) | Spark (grátis) |
| Apagar conta (LGPD) | Auth + Firestore, direto do app | Spark (grátis) |
| Verificação de fotos com Gemini, cota diária, horário do servidor | Cloud Functions (`firebase/functions`) | **Blaze** (pago por uso; há cota grátis) |

Sem as Functions o app continua funcionando: login e backup funcionam, e as fotos ficam
**pendentes** (são conferidas depois) em vez de reprovadas.

## O que já está configurado

- Projeto, app Web, Firestore (`southamerica-east1`, regras publicadas) e os provedores
  **E-mail/senha**, **Google** e **Anônimo** (só para contar cota; nunca aparece como "logado").
- Domínio `thiagod11lopes-ops.github.io` autorizado para login com Google.
- `deploy-pages.yml` já injeta as chaves públicas `VITE_FIREBASE_*` no build do GitHub Pages.

## O que só você pode fazer

1. **Trocar para o plano Blaze** (Console → Uso e faturamento). Exige cartão. Defina um alerta de orçamento.
2. **Gravar a chave do Gemini** (nunca no chat nem no Git):
   ```bash
   cd firebase
   npx firebase-tools functions:secrets:set GEMINI_API_KEY --project zero-ao-topo-app
   ```
3. **Publicar as Functions**:
   ```bash
   cd firebase/functions && npm ci && cd ..
   npx firebase-tools deploy --only functions --project zero-ao-topo-app
   ```
4. Se publicar o app em outro domínio: adicione-o em Authentication → Configurações → Domínios
   autorizados e em `ALLOWED_ORIGINS` (parâmetro da Function; padrão já inclui Pages, localhost e Capacitor).

## Regras de segurança (`firebase/firestore.rules`)

- Só o dono (login real, **não anônimo**, com **e-mail confirmado**) lê/grava o próprio `backup/current`.
  Contas novas de e-mail e senha recebem um link de confirmação (em português) e o app mostra
  "Já confirmei" / "Reenviar e-mail". Contas do Google já vêm confirmadas. Apagar a conta funciona
  mesmo sem confirmar.
- Cada gravação precisa subir a versão em exatamente 1 (evita sobrescrever outro aparelho sem querer).
- Formato fixo (`version`, `updatedAt` do servidor, `stateJson` < 950 KB). Todo o resto é negado.
- As cotas diárias (`quota/*`) só são acessadas pelas Functions (Admin SDK).

## Cota de verificações

Por usuário: `DAILY_VERIFY_LIMIT` (padrão 80/dia). Global: `DAILY_GLOBAL_LIMIT` (padrão 3000/dia).
Dia contado em horário de Brasília. Acima do limite a foto fica pendente até o dia seguinte.

## Rodar tudo localmente (emuladores)

Precisa de Java 21+ e Node 22+.

```bash
cd firebase
./run-e2e.ps1          # Windows: testa Functions, regras e as telas de conta/backup/apagar conta
```

Para usar o app com os emuladores: em `app/.env.local`
```
VITE_FIREBASE_API_KEY=emulador
VITE_FIREBASE_PROJECT_ID=zero-ao-topo-app
VITE_FIREBASE_APP_ID=emulador
VITE_FIREBASE_EMULATOR=1
```
e `npx firebase-tools emulators:start --only auth,firestore,functions` na pasta `firebase/`.
(A porta do Firestore é 8085 porque a 8080 costuma estar ocupada pelo Docker.)

## Limitações conhecidas

- **Login com Google no app nativo**: no **Android** usa o seletor de contas nativo
  (`@capacitor-firebase/authentication`, `skipNativeAuth`). O app Android está registrado no Firebase
  (`br.com.zeroaotopo`, ID `1:898488524362:android:09d8edb57bb25078a710b3`) com a SHA-1 do keystore
  **debug**; `app/android/app/google-services.json` é gerado por
  `firebase apps:sdkconfig ANDROID <appId> --out app/android/app/google-services.json`
  (só tem identificadores públicos, não é segredo, e fica versionado). Para um APK/AAB **de release** (Play Store), cadastre também
  a SHA-1 da chave de release (e a SHA-1 do "App signing" da Play Console):
  `firebase apps:android:sha:create <appId> <SHA1>` e baixe o `google-services.json` de novo.
  No **iOS** o botão do Google fica oculto (precisa do `GoogleService-Info.plist`, feito num Mac); use e-mail e senha.
  O seletor abre no emulador, mas o login completo só foi validado no navegador; teste num celular com conta Google.
- Fotos não vão para a nuvem: o backup guarda só progresso, textos e configurações.
