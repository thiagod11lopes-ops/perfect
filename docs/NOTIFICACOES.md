# Lembretes e notificações

## O que já funciona (sem servidor, sem credenciais)

Em **Mais → Privacidade e dados** o participante liga os lembretes. Cada carta de horário
(refeições, água, treino, acordar, dormir) gera um aviso na hora em que abre.

| Canal | Como funciona | Com o app fechado? |
| --- | --- | --- |
| `native` (app Capacitor Android/iOS, item 11) | Notificações **locais** agendadas no sistema (plugin `@capacitor/local-notifications`), 48 h à frente, reagendadas a cada abertura | **Sim** |
| `web` (navegador/PWA) | `Notification` + temporizadores (6 h à frente) | **Não** — só com o app aberto/em segundo plano |
| `none` | Sem suporte | Use o `.ics` do calendário (tela inicial) |

Código: `src/utils/notifications.ts`, `src/components/ReminderHost.tsx`,
`buildReminderPlan` em `src/data/calendarExport.ts`.

Limitação conhecida: o aviso é "a carta abriu agora"; ele não sabe se a carta já foi concluída.

## Push com o app fechado no navegador (precisa de você)

O service worker (`public/sw.js`) já trata `push` e `notificationclick`. Falta o servidor:

1. Gerar chaves VAPID (`npx web-push generate-vapid-keys`).
2. Guardar a inscrição (`PushSubscription`) de cada usuário no Worker `perfect-api` (nova tabela no D1).
3. Enviar o push no horário de cada carta (Cloud Function agendada do Firebase) assinando com a chave privada VAPID.
4. No app, chamar `registration.pushManager.subscribe({ applicationServerKey })` ao ligar os lembretes.

Nada disso foi implementado porque exige as suas chaves e um deploy; no celular, o caminho recomendado é o
app Capacitor com notificações locais (não precisa de servidor).

## Privacidade e dados (mesma tela)

- Revogar/conceder a autorização de fotos para a IA.
- **Exportar meus dados**: JSON com tudo o que o app guarda no aparelho.
- **Apagar meus dados**: apaga o aparelho (perfil, progresso, fotos, preferências) e, se marcado,
  a conta e o backup na nuvem (`DELETE /api/account`). Exige digitar `APAGAR`.
