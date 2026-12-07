# Checklist de teste no celular real (um dia completo)

Marque cada item. Anote o que falhar (tela, horário, mensagem) e me envie.
Teste no **Android** (APK) e, se possível, também no **navegador do celular** com o site
`https://thiagod11lopes-ops.github.io/perfect/` instalado como app (PWA).

## 0. Preparação
- [ ] Volume do celular ligado e "Não perturbe" desligado durante o teste.
- [ ] Hora do celular em **automático** (Configurações → Data e hora).
- [ ] Internet ligada (Wi‑Fi ou 4G).

## 1. Conta e backup
- [ ] Ao abrir o app sem estar logado, aparece só a tela "Entre para começar" (e-mail, senha e "Continuar com o Google"); não dá para usar o app sem entrar.
- [ ] Quem já estava logado abre o app direto, sem pedir login de novo.
- [ ] Criar conta com e-mail e senha → chega o e-mail **em português** (veja o spam).
- [ ] Clicar no link do e-mail → voltar ao app → "Já confirmei" → aparece "Seu progresso já está salvo".
- [ ] "Esqueci a senha" → chega o e-mail de redefinição.
- [ ] Entrar com o Google (no navegador/PWA; no APK use e-mail e senha, a menos que o login nativo esteja ativo).
- [ ] Sair da conta e entrar de novo → o progresso volta.

## 2. Inscrição e rotina
- [ ] Inscrição com nome, peso e meta; aceitar regras e termos.
- [ ] Triagem de saúde: respostas de risco bloqueiam como esperado.
- [ ] Definir a rotina de cada dia da semana (horários reais seus).
- [ ] "Concluir e entrar" abre o dia com as cartas.

## 3. Cartas e janelas de horário (o ponto mais importante)
- [ ] Carta de **acordar** abre no horário e só vale na janela de 10 min.
- [ ] A aparência é a do modo celular (cartas no tamanho certo, abas de baixo grandes, botões fáceis de tocar) — igual ao `/celular` do desktop, em tela cheia, sem moldura.
- [ ] Refeições e **água** abrem na janela de 30 min e fecham no fim dela.
- [ ] Carta perdida ganha a tarja vermelha e não ganha moedas.
- [ ] Mudar a hora do celular para errada (só para teste) → o app usa a hora do servidor (precisa das Functions publicadas).

## 4. Fotos e verificação (precisa das Functions + chave publicadas)
- [ ] A câmera pede permissão e abre **ao vivo dentro do app** (botão "Abrir câmera" → "Tirar foto"). Não existe galeria nem escolha de arquivo.
- [ ] Negar a câmera mostra o aviso "A câmera está bloqueada" e a carta não pode ser concluída.
- [ ] Foto de refeição: aprova ou reprova com mensagem clara.
- [ ] Água: o cartão mostra "A câmera só confere se a imagem é verdadeira e mostra água. Ela não mede a quantidade de ml."
- [ ] Água, copo/garrafa **com água** fotografado de cima: aprova.
- [ ] Água, copo **vazio**: reprova ("Não vejo água no recipiente").
- [ ] Água, garrafa **fechada ou opaca**: reprova pedindo para abrir e fotografar de cima.
- [ ] Suco, refrigerante, café ou outro líquido: reprova dizendo a cor ("O líquido que vejo é amarelo, não é água").
- [ ] Sem internet: a foto fica **pendente** (não reprovada) e é conferida depois.
- [ ] Mesma foto repetida é recusada.

## 5. Lembretes (notificações)
- [ ] Mais → Privacidade e dados → ligar lembretes → o Android pede permissão.
- [ ] Fechar o app por completo: o lembrete toca na hora da carta (som/vibração).
- [ ] Desligar lembretes cancela os próximos.

## 6. Moedas, prêmio e fim de ciclo
- [ ] Moedas somam e respeitam o teto diário.
- [ ] Portões de semana bloqueiam/liberam como nas regras.
- [ ] Prêmio: o botão leva ao contato do coach correto (Instagram @drcristianosantos).

## 7. Privacidade
- [ ] "Exportar meus dados" baixa o arquivo.
- [ ] "Apagar tudo" (digitando APAGAR) apaga o aparelho e, logado, também a conta e o backup na nuvem.

## 8. Geral
- [ ] Nenhuma tela em branco ou texto cortado no celular.
- [ ] Rotação de tela e botão "voltar" do Android se comportam bem.
- [ ] Bateria/consumo normais após um dia de uso.
