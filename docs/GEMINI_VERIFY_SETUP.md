# Verificação de fotos (dieta / água / treino / hábitos) com Gemini

A chave **nunca** vai no APK, PWA, iOS ou GitHub Pages. O app chama a Cloud Function
`api` (Firebase), que guarda a chave no Secret Manager. Configuração completa em
[`FIREBASE_SETUP.md`](./FIREBASE_SETUP.md).

## Local (Vite)

1. Em `app/.env`:
   ```
   GEMINI_API_KEY=sua_chave
   ```
2. `npm run dev` — o middleware `POST /api/verify-photo` usa a chave (sem Firebase).

## Produção

```bash
cd firebase
npx firebase-tools functions:secrets:set GEMINI_API_KEY --project zero-ao-topo-app
npx firebase-tools deploy --only functions --project zero-ao-topo-app
```

Requer plano Blaze. O build do app usa as variáveis `VITE_FIREBASE_*` (públicas), já definidas em
`deploy-pages.yml`; para APK/iOS use as mesmas em `app/.env.production` antes de `npm run build`.

## Travas da Function (`firebase/functions/src/index.js`)

- **Login obrigatório:** exige token do Firebase (conta real ou sessão anônima). Sem token → `401`.
- **Cota por usuário** (`DAILY_VERIFY_LIMIT`, padrão 80/dia) e **teto global** (`DAILY_GLOBAL_LIMIT`, 3000/dia) → `429` com `unavailable: true` (a foto fica pendente).
- **Origem (CORS):** só navegadores vindos de `ALLOWED_ORIGINS`.
- **Tamanho:** corpo acima de 2 MB → `413`.

## Fluxo

1. Carta de dieta → app monta itens do cardápio da refeição
2. `POST /verify-photo` `{ mode: "dieta", photoDataUrl, expectedItems, ... }`
3. Dieta: a IA só marca o que viu / o que faltou; a decisão é do código (`evaluateMealResult`): aprova com **≥ 70%** dos itens do cardápio na foto. Abaixo disso a mensagem lista o que falta para passar. Regras em `firebase/test/meal-verdict.mjs`.
4. Água: `mode: "agua"`. A IA só devolve fatos visíveis (recipiente, líquido visível, é água, cor, recipiente opaco, foto de tela) e a decisão é do código (`evaluateWaterResult`): aprova só com **água visível no recipiente**; copo vazio, recipiente opaco, outro líquido (a mensagem diz a cor) e foto de tela são reprovados. **Não mede ml.** A foto vem sempre da câmera ao vivo do app (sem galeria). Regras testadas sem rede em `firebase/test/water-verdict.mjs`.
5. Treino e hábitos com foto (treino, movimento, descanso ativo, check-out, abdominais, aula): `mode: "atividade"` com `activity` (`treino`, `movimento`, `descanso`, `checkout`, `abdominais`, `aula`, `habito`), `challengeTitle`, `description` e `proofHint`. O Gemini aprova só se a foto comprova a atividade e não parece imagem de banco/tela de terceiros.
6. Cartas de confirmação (acordar, sono, jejum) não usam foto: só o botão dentro da janela de 10 minutos.
