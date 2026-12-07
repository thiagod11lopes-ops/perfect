/** Núcleo da verificação por IA: usado pela Cloud Function `api` e pelo middleware do Vite (dev). */

export const GEMINI_MODEL = 'gemini-3.5-flash-lite'

export function parseDataUrl(photoDataUrl) {
  const m = /^data:([^;]+);base64,(.+)$/s.exec(photoDataUrl || '')
  if (!m) return null
  return { mimeType: m[1], data: m[2] }
}

function parseModelJson(text) {
  try {
    return JSON.parse(text)
  } catch {
    const start = text.indexOf('{')
    const end = text.lastIndexOf('}')
    if (start >= 0 && end > start) return JSON.parse(text.slice(start, end + 1))
    throw new Error('Resposta Gemini inválida (JSON).')
  }
}

async function callGeminiJson(apiKey, { system, userText, photoDataUrl }) {
  const image = parseDataUrl(photoDataUrl)
  if (!image) throw new Error('Imagem inválida para análise.')

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(apiKey)}`
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [
        {
          role: 'user',
          parts: [
            { text: userText },
            { inlineData: { mimeType: image.mimeType, data: image.data } },
          ],
        },
      ],
      generationConfig: {
        responseMimeType: 'application/json',
      },
    }),
  })

  if (!res.ok) {
    const errText = await res.text().catch(() => '')
    throw new Error(`Gemini ${res.status}: ${errText.slice(0, 180) || res.statusText}`)
  }

  const payload = await res.json()
  const text =
    payload.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || ''
  if (!text.trim()) throw new Error('Gemini não retornou conteúdo.')
  return parseModelJson(text)
}

function formatMealVerdict(result, mealTitle) {
  const matched = (result.matchedItems || []).filter(Boolean)
  const missing = (result.missingItems || []).filter(Boolean)
  const parts = []

  if (result.approved) {
    parts.push(`${mealTitle} ok`)
    if (matched.length) parts.push(`vi: ${matched.slice(0, 5).join(', ')}`)
    if (missing.length) parts.push(`não vi com clareza: ${missing.slice(0, 3).join(', ')}`)
  } else if (!result.isFoodPlate) {
    parts.push(result.message || 'A foto não parece um prato de comida do cardápio.')
  } else {
    parts.push(result.message || `${mealTitle} não confere com o cardápio.`)
    if (matched.length) parts.push(`encontrei: ${matched.slice(0, 4).join(', ')}`)
    if (missing.length) parts.push(`faltou: ${missing.slice(0, 4).join(', ')}`)
  }

  const conf =
    typeof result.confidence === 'number' && Number.isFinite(result.confidence)
      ? ` · ${Math.round(Math.min(1, Math.max(0, result.confidence)) * 100)}%`
      : ''
  return `${parts.join(' · ')}${conf}`
}

function clientApproveMeal(result, expectedCount) {
  if (!result.isFoodPlate) return false
  const matched = result.matchedItems?.length ?? 0
  if (expectedCount <= 0) return Boolean(result.approved)
  const ratio = matched / expectedCount
  if (ratio >= 0.5) return true
  if (result.approved && ratio >= 0.35) return true
  if (result.approved && matched >= 2 && expectedCount <= 4) return true
  return false
}

async function verifyDieta(apiKey, body) {
  const mealTitle = body.mealTitle || 'Refeição'
  const items = Array.isArray(body.expectedItems) ? body.expectedItems : []
  if (!items.length) {
    return {
      approved: false,
      confidence: 0.2,
      message: 'Não achei o cardápio desta refeição para comparar.',
    }
  }

  const expectedList = items
    .map((i) => `- ${i.name}${i.amount ? ` (${i.amount})` : ''}`)
    .join('\n')

  const result = await callGeminiJson(apiKey, {
    system: [
      'Você verifica fotos de refeições de um desafio de dieta.',
      'Compare a foto com a lista esperada do cardápio.',
      'NÃO calcule calorias.',
      'Seja tolerante a ângulo, porção e preparo (ex.: frango desfiado vs peito).',
      'Aprove se a foto for um prato/refeição e a maior parte dos itens esperados estiver presente ou claramente sugerida.',
      'Rejeite se não for comida, se for só bebida, ou se o prato for claramente outro cardápio.',
      'Responda só JSON válido com as chaves pedidas.',
    ].join(' '),
    userText: [
      `Desafio: ${body.challengeTitle || mealTitle}`,
      `Refeição: ${mealTitle}`,
      'Itens esperados do cardápio:',
      expectedList,
      '',
      'Retorne JSON:',
      '{',
      '  "isFoodPlate": boolean,',
      '  "detectedItems": string[],',
      '  "matchedItems": string[],',
      '  "missingItems": string[],',
      '  "approved": boolean,',
      '  "confidence": number,',
      '  "message": string',
      '}',
      'matchedItems/missingItems devem usar nomes próximos aos da lista esperada.',
    ].join('\n'),
    photoDataUrl: body.photoDataUrl,
  })

  const approved = clientApproveMeal(result, items.length)
  return {
    approved,
    confidence: Math.min(1, Math.max(0, Number(result.confidence) || (approved ? 0.75 : 0.4))),
    message: formatMealVerdict({ ...result, approved }, mealTitle),
  }
}

/** Confiança mínima da IA para aceitar uma foto de água. */
export const WATER_MIN_CONFIDENCE = 0.5

/** Aviso fixo mostrado junto da aprovação: a IA confere a água, não mede os ml. */
export const WATER_NOT_MEASURED_NOTE = 'A câmera só confere se a imagem é verdadeira e mostra água; ela não mede a quantidade de ml.'

function cleanColor(value) {
  return String(value ?? '')
    .replace(/[^\p{L}\p{N}\s,-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40)
}

/**
 * Decide o resultado da foto de água a partir dos campos devolvidos pela IA.
 * Só aprova com água visível dentro do recipiente; copo vazio, outro líquido, recipiente opaco
 * e foto de tela/impressão são reprovados com uma mensagem clara. Não mede volume.
 */
export function evaluateWaterResult(result) {
  const r = result && typeof result === 'object' ? result : {}
  const conf = Math.min(1, Math.max(0, Number(r.confidence) || 0))
  const reject = (message, confidence = conf) => ({ approved: false, confidence, message })

  if (r.looksLikeScreenOrPrint === true) {
    return reject('A imagem parece uma foto de tela ou impressão. Tire a foto do copo ou garrafa de verdade, ao vivo.')
  }
  if (r.containerVisible !== true) {
    return reject('Não vejo copo ou garrafa na foto. Mostre o recipiente de cima, com a água dentro.')
  }
  if (r.liquidVisible !== true) {
    return reject(
      r.opaqueContainer === true
        ? 'Não consegui ver o líquido: o recipiente é opaco. Abra a garrafa e fotografe de cima, mostrando a água lá dentro.'
        : 'Não vejo água no recipiente: ele parece vazio. Encha o copo ou a garrafa e tire a foto de cima.',
    )
  }
  if (r.isWater !== true) {
    const color = cleanColor(r.liquidColor)
    return reject(
      color
        ? `O líquido que vejo é ${color}, não é água. Carta reprovada: a missão pede água.`
        : 'O líquido que vejo não é água (não consegui identificar a cor). Carta reprovada: a missão pede água.',
    )
  }
  if (conf < WATER_MIN_CONFIDENCE) {
    return reject('Não tenho certeza de que é água. Tire outra foto de cima, com boa luz e a garrafa aberta.')
  }
  return {
    approved: true,
    confidence: conf,
    message: `Água ok: vi água no recipiente (${Math.round(conf * 100)}%). ${WATER_NOT_MEASURED_NOTE}`,
  }
}

async function verifyAgua(apiKey, body) {
  const result = await callGeminiJson(apiKey, {
    system: [
      'Você verifica fotos de hidratação de um desafio. A foto deve mostrar ÁGUA dentro de um copo ou garrafa, vista de cima.',
      'Você NUNCA mede nem estima o volume (ml) e NUNCA calcula calorias: só diz o que está visível.',
      'Um recipiente vazio, sem líquido visível, NÃO é água: marque liquidVisible=false.',
      'Se o recipiente for opaco e não der para ver o líquido dentro (garrafa fechada ou de cor sólida), marque opaqueContainer=true e liquidVisible=false.',
      'isWater=true só quando o líquido visível for água: incolor/transparente (pode ter gás, gelo ou rodela de limão).',
      'Qualquer outro líquido (suco, refrigerante, café, chá, leite, bebida isotônica ou colorida, álcool) é isWater=false, e você descreve a cor em liquidColor em português (ex.: amarelo, marrom, vermelho, branco, laranja, verde).',
      'Se a foto parecer ser de uma tela de celular/computador ou de uma imagem impressa, marque looksLikeScreenOrPrint=true.',
      'Responda só JSON válido com as chaves pedidas.',
    ].join(' '),
    userText: [
      `Desafio: ${body.challengeTitle || 'Água'}.`,
      'Retorne JSON:',
      '{',
      '  "containerVisible": boolean,',
      '  "opaqueContainer": boolean,',
      '  "liquidVisible": boolean,',
      '  "isWater": boolean,',
      '  "liquidColor": string,',
      '  "looksLikeScreenOrPrint": boolean,',
      '  "confidence": number',
      '}',
    ].join('\n'),
    photoDataUrl: body.photoDataUrl,
  })

  return evaluateWaterResult(result)
}

/**
 * @param {string} apiKey
 * @param {{ mode: string, photoDataUrl: string, challengeTitle?: string, mealTitle?: string, expectedItems?: Array<{name:string,amount?:string}>, waterMl?: number }} body
 */
const ACTIVITY_RULES = {
  treino: {
    label: 'treino físico',
    accept:
      'academia, equipamentos ou pesos, pessoa se exercitando (musculação, corrida, bicicleta, funcional, aula), ambiente de treino com roupa esportiva, ou tela/relógio de aplicativo de treino com a sessão registrada',
    reject:
      'comida, selfie casual sem contexto de exercício (sofá, cama, escritório), paisagens aleatórias, prints de redes sociais ou imagens tiradas da internet',
    screens: true,
  },
  movimento: {
    label: 'movimento leve (caminhada, mobilidade ou alongamento)',
    accept:
      'pessoa caminhando ou se alongando, tênis, rua/parque/calçada, tapete de alongamento ou ambiente claramente de movimento',
    reject: 'comida, objetos aleatórios sem relação, telas de redes sociais ou imagens da internet',
    screens: true,
  },
  descanso: {
    label: 'descanso ativo (alongamento, caminhada leve, yoga, respiração ou pausa consciente)',
    accept:
      'pessoa alongando, caminhando leve, praticando yoga/respiração, ou ambiente claramente de recuperação (tapete, parque, natureza com a pessoa presente)',
    reject: 'comida, objetos aleatórios, telas de redes sociais ou imagens da internet',
    screens: true,
  },
  checkout: {
    label: 'check-out do dia (selfie noturna ou print do resumo do dia)',
    accept:
      'selfie ou foto da pessoa à noite em casa, ou print/foto de tela mostrando resumo do dia, agenda, diário, lista de tarefas ou o próprio resumo do app',
    reject: 'comida, paisagens aleatórias, imagens da internet ou fotos sem relação com encerrar o dia',
    screens: true,
  },
  abdominais: {
    label: 'abdominais (execução do exercício)',
    accept:
      'pessoa fazendo abdominais ou remada abdominal, posição de abdominal no chão/colchonete, ou frame de vídeo do exercício',
    reject: 'comida, selfies sem exercício, objetos aleatórios ou imagens da internet',
    screens: false,
  },
  aula: {
    label: 'aula coletiva (spinning, jump, step, dança ou similar)',
    accept:
      'sala/estúdio/academia com aula, bicicletas de spinning, step, jump, grupo se exercitando, ou a pessoa participando da aula',
    reject: 'comida, selfies sem contexto de aula/academia, objetos aleatórios ou imagens da internet',
    screens: false,
  },
  habito: {
    label: 'hábito do desafio',
    accept: 'foto que mostre claramente a pessoa ou o ambiente realizando o hábito descrito',
    reject: 'imagens aleatórias, comida sem relação, prints de redes sociais ou imagens da internet',
    screens: true,
  },
}

async function verifyAtividade(apiKey, body) {
  const key = String(body.activity || 'habito').toLowerCase()
  const rule = ACTIVITY_RULES[key] || ACTIVITY_RULES.habito
  const title = body.challengeTitle || rule.label
  const hint = body.proofHint ? `Prova esperada na carta: ${body.proofHint}` : ''
  const desc = body.description ? `Descrição da carta: ${body.description}` : ''

  const result = await callGeminiJson(apiKey, {
    system: [
      'Você verifica fotos de comprovação de um desafio de saúde de 28 dias.',
      `Esta carta comprova: ${rule.label}.`,
      `Aprove se a foto mostrar: ${rule.accept}.`,
      `Rejeite: ${rule.reject}.`,
      rule.screens
        ? 'Prints de tela só valem quando forem a própria prova pedida.'
        : 'Rejeite foto de uma tela mostrando outra foto ou vídeo da internet.',
      'Rejeite imagens que pareçam foto de monitor/celular exibindo uma foto de terceiros ou imagem de banco de imagens.',
      'Seja tolerante com ângulo, iluminação e enquadramento; não exija rosto visível.',
      'Não faça julgamento de corpo ou aparência. Responda só JSON válido com as chaves pedidas.',
    ].join(' '),
    userText: [
      `Carta: ${title}`,
      desc,
      hint,
      '',
      'Retorne JSON:',
      '{',
      '  "isRelevant": boolean,',
      '  "isStockOrScreenCopy": boolean,',
      '  "approved": boolean,',
      '  "confidence": number,',
      '  "message": string',
      '}',
      'message: uma frase curta em português dizendo o que você viu e por que aprovou ou rejeitou.',
    ]
      .filter(Boolean)
      .join('\n'),
    photoDataUrl: body.photoDataUrl,
  })

  const approved = Boolean(result.approved && result.isRelevant && !result.isStockOrScreenCopy)
  const conf = Math.min(1, Math.max(0, Number(result.confidence) || (approved ? 0.75 : 0.35)))
  const text = (result.message || '').trim()
  return {
    approved,
    confidence: conf,
    message:
      text ||
      (approved
        ? `Comprovação aceita (${Math.round(conf * 100)}%).`
        : `A foto não comprova: ${rule.label}.`),
  }
}

export async function handleVerifyPhoto(apiKey, body) {
  if (!apiKey || apiKey.length < 8) {
    return {
      approved: false,
      confidence: 0,
      unavailable: true,
      message: 'Servidor sem GEMINI_API_KEY configurada.',
    }
  }
  if (!body?.photoDataUrl || !String(body.photoDataUrl).startsWith('data:image/')) {
    return {
      approved: false,
      confidence: 0.18,
      message: 'A imagem não parece válida. Envie outra foto mais nítida.',
    }
  }

  const mode = String(body.mode || '').toLowerCase()
  if (mode === 'dieta') return verifyDieta(apiKey, body)
  if (mode === 'agua') return verifyAgua(apiKey, body)
  if (mode === 'atividade') return verifyAtividade(apiKey, body)
  return {
    approved: false,
    confidence: 0.2,
    message: `Modo de verificação não suportado: ${mode || '—'}`,
  }
}

export function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    req.on('data', (c) => chunks.push(c))
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8')
        resolve(raw ? JSON.parse(raw) : {})
      } catch (err) {
        reject(err)
      }
    })
    req.on('error', reject)
  })
}
