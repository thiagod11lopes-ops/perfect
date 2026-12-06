# Roteiro do piloto fechado (28 dias)

> Este roteiro é um **plano**: nenhum item dele foi executado. Ele existe para você decidir quando e como
> colocar o app na mão de pessoas reais com segurança. O que o código já garante (testes automáticos) está
> em `.github/workflows/ci.yml`; o que só pessoas e aparelhos reais conseguem provar está aqui.

## 1. Objetivo
Descobrir, com poucas pessoas, antes das lojas:
1. O fluxo de 28 dias fecha de ponta a ponta (cadastro → cartas → portões → prêmio)?
2. A IA de fotos erra pouco o bastante para o participante confiar (falsos "recusado")?
3. A economia de moedas é justa (quem se esforça passa; quem não se esforça não passa)?
4. As janelas de horário (30 min refeição/água, 10 min acordar/dormir) cabem na vida real?
5. Alguém sente desconforto/risco (saúde, privacidade)? Isso interrompe o piloto.

## 2. Pré-requisitos (nada de convidar ninguém antes)
| # | Item | Quem | Status |
|---|------|------|--------|
| 1 | Plano Blaze + Functions publicadas + chave Gemini **nova** gravada com `functions:secrets:set` (`docs/FIREBASE_SETUP.md`) | você | pendente |
| 2 | Firebase: Auth (e-mail/senha, Google, anônimo), Firestore e regras publicadas, domínio do Pages autorizado (`docs/FIREBASE_SETUP.md`) | feito pelo agente | ok |
| 3 | Chaves públicas `VITE_FIREBASE_*` no build do Pages (`deploy-pages.yml`) | feito pelo agente | ok |
| 4 | Revisão **jurídica** dos Termos e da Política (`data/legal.ts` é minuta) | advogado | pendente |
| 5 | Revisão do **coach/médico** das 7 perguntas de triagem e das regras de bloqueio (`data/healthScreening.ts`) | coach | pendente |
| 6 | Contato do coach para resgate do prêmio (`PRIZE_CONFIG.contactUrl`) | coach | pendente |
| 7 | CI verde no `main` (aba *Actions*) | automático | ver abaixo |
| 8 | APK de teste instalável em 2+ Androids (`docs/MOBILE_BUILD.md`) | você | pendente |

## 3. Quem entra
- **15 a 30 pessoas**, 18+ anos, conhecidas do coach (canal de suporte direto).
- Mistura de perfis: com e sem rotina fixa; com e sem treino prévio; pelo menos 2 pessoas que moram sozinhas e 2 com agenda caótica (turnos).
- **Fora**: gestantes, quem tem transtorno alimentar, quem respondeu "sim" em perguntas de liberação **sem** autorização do médico (o app já bloqueia/pede liberação; confirmar que o bloqueio funcionou).
- Cada participante assina o aceite dentro do app (Termos, Privacidade, autorização de fotos para a IA) e recebe por escrito: "é um teste, pode ter erros, você pode parar e apagar seus dados quando quiser (Mais → Privacidade e dados)".

## 4. Aparelhos mínimos
Android 10+ (2 marcas diferentes), um Android de entrada (≤ 3 GB RAM), iPhone com Safari (PWA) e, se possível, outro com o app via TestFlight.
Testar em cada um: câmera, lembretes (permissão), login por e-mail e por Google, troca de aparelho (backup/restauração), modo avião no meio de uma foto.

## 5. Calendário
| Quando | O que acontece |
|---|---|
| Semana −1 | Pré-requisitos 1–8; ensaio interno de 3 dias com 2 pessoas da equipe |
| Dia 0 | Convite + instruções + grupo de suporte; cadastro assistido dos 3 primeiros |
| Dias 1–3 | Acompanhar de perto: cadastro, primeira foto, lembretes, horário do servidor |
| Dia 7, 14, 21 | Pesquisa de 5 perguntas (abaixo) + revisão de métricas; correções entram em lote semanal |
| Dia 28 | Fim de ciclo, resgate do prêmio (testar o código `ZT-XXXX-XXXX` de ponta a ponta) |
| Dia 30 | Entrevista curta (15 min) com 5 participantes + decisão go/no-go |

## 6. O que medir (por participante, do banco/backup e do relato)
- **Funil**: convidados → cadastraram → concluíram o dia 1 → dia 7 → dia 14 → dia 28.
- **IA**: cartas enviadas, aprovadas, recusadas; "Verificação pendente" (verificador fora do ar) e tempo até resolver; recusas contestadas pelo participante (amostra de 20 fotos conferidas por uma pessoa).
- **Foto repetida**: quantas foram barradas e quantas eram falsos positivos (participante relata "tirei foto nova e barrou").
- **Janelas**: cartas perdidas por horário (por tipo) e relato de "não deu tempo".
- **Economia**: moedas por semana vs. portões (3000/6000/9000/12000); quem ficou travado e por quê.
- **Peso**: variação informada (apenas para o coach acompanhar; não é meta de produto).
- **Suporte**: nº de mensagens, tempo de resposta, causas mais comuns.

Pesquisa rápida (dias 7/14/21), nota 1–5 + texto livre: (1) Entendi o que fazer a cada dia? (2) A IA me tratou de forma justa? (3) Os horários cabem na minha rotina? (4) Os lembretes ajudaram? (5) O que mais me irritou?

## 7. Critérios de sucesso (go) e de parada (no-go)
**Go para as lojas** se, ao fim do piloto:
- ≥ 60% dos que fizeram o dia 1 chegam ao dia 14, e ≥ 40% ao dia 28;
- falsos "recusado" da IA ≤ 5% na amostra conferida;
- cartas perdidas por "horário apertado" ≤ 10% do total de cartas de refeição/água;
- nenhum incidente de privacidade; nenhum participante relata desconforto de saúde causado pelo app;
- nota média ≥ 4 nas perguntas 1 e 2.

**Parar imediatamente** (pausar convites, avisar todos) se: qualquer relato de mal-estar ligado às orientações do app; vazamento/exposição de dados; chave de API exposta ou custo fora do controle (cota diária por usuário `DAILY_VERIFY_LIMIT` estourando em massa).

## 8. Rotina de acompanhamento
- Diário (5 min): Console do Firebase (Functions: erros e logs; Authentication: usuários; Uso e faturamento; quota Gemini), mensagens do grupo.
- Semanal: lote de correções → CI verde → publicar → avisar o grupo. Nunca publicar na sexta à noite.
- Todo bug reproduzível vira um script em `app/scripts/verify-*.mjs` e entra na matriz do CI antes da correção.

## 9. Depois do piloto
Corrigir o que apareceu, atualizar textos legais com a revisão do advogado, só então enviar para Play Store/App Store seguindo `docs/MOBILE_BUILD.md`
(Política de Privacidade pública, declaração de dados, classificação 18+).
