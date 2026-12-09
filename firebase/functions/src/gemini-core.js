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

/** Fração mínima dos itens do cardápio que precisam aparecer na foto (70%). */
export const MEAL_MIN_MATCH_RATIO = 0.7

function normMealItem(value) {
  return String(value ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function expectedMealNames(expectedItems) {
  if (!Array.isArray(expectedItems)) return []
  return expectedItems
    .map((item) => (typeof item === 'string' ? item : item?.name))
    .map((name) => String(name ?? '').trim())
    .filter(Boolean)
}

/** Cruza o que a IA disse ter visto com a lista oficial do cardápio. */
export function matchMealItems(expectedNames, matchedFromModel) {
  const claimed = (matchedFromModel || []).map(normMealItem).filter(Boolean)
  const matched = []
  const missing = []
  for (const name of expectedNames) {
    const needle = normMealItem(name)
    if (!needle) continue
    const hit = claimed.some(
      (c) => c === needle || c.includes(needle) || needle.includes(c),
    )
    if (hit) matched.push(name)
    else missing.push(name)
  }
  return { matched, missing }
}

/**
 * Decide a refeição a partir dos itens casados pela IA.
 * Aprova com ≥ 70% do cardápio visível; abaixo disso lista o que falta para passar.
 */
export function evaluateMealResult(result, expectedItems, mealTitle = 'Refeição') {
  const expectedNames = expectedMealNames(expectedItems)
  if (!expectedNames.length) {
    return {
      approved: false,
      confidence: 0.2,
      matchRatio: 0,
      matchedItems: [],
      missingItems: [],
      message: 'Não achei o cardápio desta refeição para comparar.',
    }
  }

  const r = result && typeof result === 'object' ? result : {}
  const confRaw = Number(r.confidence)
  const conf = Number.isFinite(confRaw) ? Math.min(1, Math.max(0, confRaw)) : 0.4

  if (r.isFoodPlate !== true) {
    return {
      approved: false,
      confidence: conf,
      matchRatio: 0,
      matchedItems: [],
      missingItems: expectedNames,
      message:
        (typeof r.message === 'string' && r.message.trim()) ||
        'A foto não parece um prato de comida do cardápio. Enquadre a refeição completa.',
    }
  }

  const { matched, missing } = matchMealItems(expectedNames, r.matchedItems)
  const matchRatio = matched.length / expectedNames.length
  const pct = Math.round(matchRatio * 100)
  const approved = matchRatio + 1e-9 >= MEAL_MIN_MATCH_RATIO
  const confidence = Number.isFinite(confRaw)
    ? conf
    : approved
      ? Math.max(0.7, matchRatio)
      : Math.min(0.55, matchRatio + 0.15)

  if (approved) {
    const parts = [`${mealTitle} ok · ${pct}% do cardápio`]
    if (matched.length) parts.push(`vi: ${matched.slice(0, 6).join(', ')}`)
    if (missing.length) parts.push(`sem exigir agora: ${missing.slice(0, 3).join(', ')}`)
    return {
      approved: true,
      confidence,
      matchRatio,
      matchedItems: matched,
      missingItems: missing,
      message: parts.join(' · '),
    }
  }

  const need = missing.length ? missing.join(', ') : 'mais itens do cardápio'
  return {
    approved: false,
    confidence,
    matchRatio,
    matchedItems: matched,
    missingItems: missing,
    message: `${mealTitle}: ${pct}% do cardápio (mínimo 70%). Para aprovar, inclua: ${need}.`,
  }
}

async function verifyDieta(apiKey, body) {
  const mealTitle = body.mealTitle || 'Refeição'
  const items = Array.isArray(body.expectedItems) ? body.expectedItems : []
  if (!items.length) {
    return evaluateMealResult({}, items, mealTitle)
  }

  const expectedList = items
    .map((i) => `- ${i.name}${i.amount ? ` (${i.amount})` : ''}`)
    .join('\n')

  const result = await callGeminiJson(apiKey, {
    system: [
      'Você analisa fotos de refeições de um desafio de dieta.',
      'Compare a foto com a lista esperada do cardápio.',
      'NÃO calcule calorias e NÃO decida a aprovação final (o servidor calcula a % ).',
      'Seja tolerante a ângulo, porção e preparo (ex.: frango desfiado vs peito grelhado).',
      'Para cada item da lista: se aparecer ou estiver claramente sugerido na foto, coloque em matchedItems;',
      'se não aparecer, coloque em missingItems. Use nomes próximos aos da lista.',
      'isFoodPlate=false só se não for comida / for só bebida / for foto de tela ou outro prato sem relação.',
      'Responda só JSON válido com as chaves pedidas.',
    ].join(' '),
    userText: [
      `Desafio: ${body.challengeTitle || mealTitle}`,
      `Refeição: ${mealTitle}`,
      'Itens esperados do cardápio (avalie TODOS):',
      expectedList,
      '',
      'Retorne JSON:',
      '{',
      '  "isFoodPlate": boolean,',
      '  "detectedItems": string[],',
      '  "matchedItems": string[],',
      '  "missingItems": string[],',
      '  "confidence": number,',
      '  "message": string',
      '}',
      'Todo item esperado deve aparecer em matchedItems OU missingItems (não omita).',
    ].join('\n'),
    photoDataUrl: body.photoDataUrl,
  })

  return evaluateMealResult(result, items, mealTitle)
}

/** Confiança mínima da IA para aceitar uma foto de água. */
export const WATER_MIN_CONFIDENCE = 0.5

/** Aviso fixo mostrado junto da aprovação: a IA confere a água, não mede os ml. */
export const WATER_NOT_MEASURED_NOTE = 'Confere se a foto é real e mostra água; não mede ml.'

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
  pre_gym: {
    label: 'a caminho do treino (roupa de academia + garrafa de água)',
    accept:
      'pessoa vestida com roupa esportiva/academia (legging, short, top, camisa dry-fit, tênis etc.) E segurando ou mostrando claramente uma garrafa de água — pode ser selfie em casa, rua ou carro; não precisa estar dentro da academia',
    reject:
      'roupa casual sem aparência de treino, ausência de garrafa de água, só a garrafa sem pessoa/roupa, comida, prints de redes sociais ou imagens da internet',
    screens: false,
  },
  story: {
    label: 'print de Story do Instagram marcando @drcristianosantos',
    accept:
      'captura de tela (print) da interface do Instagram Stories (ou similar) onde aparece claramente a menção/marcação @drcristianosantos ou drcristianosantos',
    reject:
      'foto comum da câmera sem interface do Instagram, story/print sem a marcação do handle, prints de outros apps, imagens aleatórias ou montagens sem o @',
    screens: true,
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

  // Story pede print de tela de propósito; as demais cartas rejeitam cópia de tela.
  const approved =
    key === 'story'
      ? Boolean(result.approved && result.isRelevant)
      : Boolean(result.approved && result.isRelevant && !result.isStockOrScreenCopy)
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
