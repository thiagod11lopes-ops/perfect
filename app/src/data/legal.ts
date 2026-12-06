/**
 * Termos de Uso e Política de Privacidade — MINUTA para revisão jurídica.
 * Não substitui parecer de advogado. Preencha LEGAL_CONFIG antes de publicar nas lojas.
 */
export const LEGAL_CONFIG = {
  /** Mude quando o texto mudar: usuários precisam aceitar de novo. */
  version: '2026-12-minuta-1',
  appName: 'Desafio do Zero ao Topo',
  /** Razão social / CNPJ do responsável pelo app (preencher). */
  controllerName: 'Dr. Cristiano Santos (razão social e CNPJ a preencher)',
  /** E-mail do encarregado (DPO) e para pedidos de privacidade (preencher). */
  privacyEmail: 'privacidade@exemplo.com.br',
  updatedAt: '06/12/2026',
} as const

export type LegalSection = { title: string; paragraphs: string[] }

export const DRAFT_NOTICE =
  'Minuta em revisão: este texto é um rascunho e será validado por assessoria jurídica antes da publicação oficial.'

export const TERMS_SECTIONS: LegalSection[] = [
  {
    title: '1. O que é o app',
    paragraphs: [
      `O ${LEGAL_CONFIG.appName} é um programa de 28 dias de organização de rotina, alimentação, hidratação e exercícios, com cartas diárias, moedas e prêmios. O conteúdo é educativo e coletivo.`,
    ],
  },
  {
    title: '2. Não é atendimento médico',
    paragraphs: [
      'O cardápio e os treinos são orientações gerais e não substituem consulta, diagnóstico ou tratamento individual com médico ou nutricionista.',
      'Se sentir qualquer mal-estar (tontura, dor, falta de ar, desmaio), pare imediatamente e procure atendimento. Não interrompa nem altere medicamentos sem orientação do seu médico.',
    ],
  },
  {
    title: '3. Quem pode participar',
    paragraphs: [
      'Apenas maiores de 18 anos. Pessoas grávidas, lactantes ou com histórico de transtorno alimentar não devem participar. Quem tem doenças como hipertensão, problemas cardíacos, diabetes ou doença renal/hepática deve ter liberação médica antes de começar.',
    ],
  },
  {
    title: '4. Suas responsabilidades',
    paragraphs: [
      'Informar dados verdadeiros na inscrição e nas triagens, enviar apenas fotos suas e do seu dia (sem terceiros identificáveis, sem nudez), e não tentar fraudar cartas, horários ou verificações. Fraudes podem levar à perda de moedas e do prêmio.',
    ],
  },
  {
    title: '5. Moedas e prêmio',
    paragraphs: [
      'As moedas são pontos do programa, sem valor em dinheiro. O prêmio (desconto na consulta individual online) é liberado ao completar os 28 dias com a pontuação mínima definida no app, tem prazo de validade e depende de confirmação da equipe. Regras e prazos podem ser ajustados com aviso no app.',
    ],
  },
  {
    title: '6. Verificação por inteligência artificial',
    paragraphs: [
      'As fotos das cartas são analisadas por IA para conferir se a atividade foi feita. A IA pode errar; quando o serviço estiver indisponível, a foto fica pendente e é conferida depois, sem prejuízo ao participante.',
    ],
  },
  {
    title: '7. Limitação de responsabilidade',
    paragraphs: [
      'O programa depende de esforço individual; não garantimos resultado de peso ou saúde. Na máxima extensão permitida em lei, o responsável não responde por danos decorrentes do uso do app sem acompanhamento profissional adequado ou por indisponibilidade temporária do serviço.',
    ],
  },
  {
    title: '8. Alterações e contato',
    paragraphs: [
      `Podemos atualizar estes termos; a versão em vigor fica sempre disponível no app. Dúvidas: ${LEGAL_CONFIG.privacyEmail}.`,
    ],
  },
]

export const PRIVACY_SECTIONS: LegalSection[] = [
  {
    title: '1. Quem somos',
    paragraphs: [
      `${LEGAL_CONFIG.controllerName} é o controlador dos seus dados neste app. Contato do encarregado: ${LEGAL_CONFIG.privacyEmail}.`,
    ],
  },
  {
    title: '2. Quais dados coletamos',
    paragraphs: [
      'Cadastro: nome, data de nascimento, sexo, peso, altura, meta de peso.',
      'Dados de saúde (sensíveis): respostas da triagem, problemas de saúde, medicamentos e alergias que você informar.',
      'Uso do app: rotina e horários, cartas concluídas, moedas, registros de água, refeições e treinos, notas.',
      'Fotos: imagens que você tira para comprovar as cartas. Elas são reduzidas e enviadas para análise; no aparelho guardamos apenas miniaturas por até 7 dias.',
      'Conta (opcional): e-mail e senha (guardada de forma protegida pelo Firebase) ou conta Google, para backup na nuvem.',
    ],
  },
  {
    title: '3. Para que usamos',
    paragraphs: [
      'Executar o programa (liberar cartas nos seus horários, calcular moedas e prêmio), verificar fotos, adequar a segurança da participação (triagem), manter o backup do seu progresso e prevenir fraudes. Não vendemos seus dados nem os usamos para publicidade.',
    ],
  },
  {
    title: '4. Base legal',
    paragraphs: [
      'Tratamos dados pessoais com base no seu consentimento e na execução do programa que você contratou (LGPD, art. 7º). Dados de saúde são tratados com o seu consentimento específico (art. 11). Você pode revogá-lo a qualquer momento, o que encerra o uso do app.',
    ],
  },
  {
    title: '5. Com quem compartilhamos',
    paragraphs: [
      'Google (Gemini): recebe as fotos das cartas para análise por IA, sem seu nome ou e-mail.',
      'Google (Firebase): autentica a conta (e-mail e senha ou Google), guarda o backup do progresso e hospeda o servidor que faz a ponte com a IA (dados em nuvem, possivelmente fora do Brasil).',
      'Não compartilhamos com terceiros além desses operadores, salvo obrigação legal.',
    ],
  },
  {
    title: '6. Por quanto tempo guardamos',
    paragraphs: [
      'No aparelho: enquanto você usar o app ou até apagar os dados. Na nuvem: enquanto a conta existir; ao excluir a conta, apagamos o login e o backup. Fotos não são armazenadas no servidor depois da análise.',
    ],
  },
  {
    title: '7. Seus direitos',
    paragraphs: [
      'Você pode confirmar o tratamento, acessar, corrigir, exportar e excluir seus dados, revogar consentimentos e pedir informações sobre compartilhamento. Em "Mais → Privacidade e dados" há exportação e exclusão. Outros pedidos: ' + LEGAL_CONFIG.privacyEmail + '.',
    ],
  },
  {
    title: '8. Segurança e crianças',
    paragraphs: [
      'Usamos conexão criptografada, códigos de acesso temporários e limite de tentativas. Nenhum sistema é 100% seguro. O app é proibido para menores de 18 anos.',
    ],
  },
]

export const AI_CONSENT_TEXT =
  'Autorizo o envio das fotos das minhas cartas para análise por inteligência artificial (Google Gemini) para validar as atividades. Sem essa autorização as cartas com foto não podem ser concluídas.'
