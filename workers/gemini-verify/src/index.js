/**
 * Cloudflare Worker — proxy de verificação de foto (dieta/água) via Gemini.
 * A chave fica em GEMINI_API_KEY (secret do Worker). O app cliente nunca vê a key.
 */

const GEMINI_MODEL = 'gemini-3.5-flash-lite'

function parseDataUrl(photoDataUrl) {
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

async function verifyAgua(apiKey, body) {
  const mlHint =
    typeof body.waterMl === 'number' && body.waterMl > 0
      ? ` Volume sugerido da carta: ${body.waterMl} ml (não precisa medir com precisão).`
      : ''

  const result = await callGeminiJson(apiKey, {
    system: [
      'Você verifica fotos de hidratação (copo, garrafa ou squeeze com água).',
      'Aprove se houver recipiente de bebida com água (ou claramente usado para água).',
      'Rejeite comida, selfies sem recipiente, imagens vazias ou irrelevantes.',
      'Não estime calorias. Responda só JSON.',
    ].join(' '),
    userText: [
      `Desafio: ${body.challengeTitle || 'Água'}.${mlHint}`,
      'Retorne JSON:',
      '{',
      '  "isWaterPhoto": boolean,',
      '  "approved": boolean,',
      '  "confidence": number,',
      '  "message": string',
      '}',
    ].join('\n'),
    photoDataUrl: body.photoDataUrl,
  })

  const approved = Boolean(result.approved && result.isWaterPhoto)
  const conf = Math.min(1, Math.max(0, Number(result.confidence) || (approved ? 0.8 : 0.35)))
  return {
    approved,
    confidence: conf,
    message:
      (result.message || '').trim() ||
      (approved
        ? `Água ok · evidência aceita (${Math.round(conf * 100)}%).`
        : 'A foto não parece um copo/garrafa d’água.'),
  }
}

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

async function handleVerifyPhoto(apiKey, body) {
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

/** Tamanho máximo do corpo (a foto do app é reduzida a ~1024 px / JPEG, bem abaixo disso). */
const MAX_BODY_BYTES = 2 * 1024 * 1024

/** Fallback sem binding: limite por IP, por instância do Worker (melhor esforço). */
const FALLBACK_LIMIT = 20
const FALLBACK_WINDOW_MS = 60_000
const fallbackHits = new Map()

function allowedOrigins(env) {
  return String(env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
}

/** Retorna a origin se permitida; senão null. Requisições sem Origin (curl, scripts) são recusadas. */
function resolveAllowedOrigin(req, env) {
  const origin = req.headers.get('Origin')
  if (!origin) return null
  return allowedOrigins(env).includes(origin) ? origin : null
}

function corsHeaders(allowedOrigin) {
  const headers = {
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  }
  if (allowedOrigin) headers['Access-Control-Allow-Origin'] = allowedOrigin
  return headers
}

function jsonResponse(allowedOrigin, status, payload) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json',
      ...corsHeaders(allowedOrigin),
    },
  })
}

function rejected(origin, status, message) {
  return jsonResponse(origin, status, {
    approved: false,
    confidence: 0,
    message,
    // 429 = limite de uso: o app deve tentar de novo mais tarde, sem punir o usuário.
    ...(status === 429 ? { unavailable: true } : {}),
  })
}

function clientKey(req) {
  return req.headers.get('CF-Connecting-IP') || 'unknown'
}

async function isRateLimited(req, env) {
  const key = clientKey(req)
  if (env.RATE_LIMITER && typeof env.RATE_LIMITER.limit === 'function') {
    const { success } = await env.RATE_LIMITER.limit({ key })
    return !success
  }
  const now = Date.now()
  if (fallbackHits.size > 5000) {
    for (const [k, v] of fallbackHits) if (v.resetAt <= now) fallbackHits.delete(k)
  }
  const hit = fallbackHits.get(key)
  if (!hit || hit.resetAt <= now) {
    fallbackHits.set(key, { count: 1, resetAt: now + FALLBACK_WINDOW_MS })
    return false
  }
  hit.count += 1
  return hit.count > FALLBACK_LIMIT
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const origin = resolveAllowedOrigin(request, env)

    if (url.pathname !== '/api/verify-photo') {
      return rejected(origin, 404, 'Not found. Use POST /api/verify-photo')
    }

    if (!origin) return rejected(null, 403, 'Origem não autorizada.')

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(origin) })
    }

    if (request.method !== 'POST') return rejected(origin, 405, 'Use POST.')

    const declaredLength = Number(request.headers.get('Content-Length') || 0)
    if (declaredLength > MAX_BODY_BYTES) {
      return rejected(origin, 413, 'Imagem muito grande. Tire outra foto.')
    }

    if (await isRateLimited(request, env)) {
      return rejected(origin, 429, 'Muitas verificações seguidas. Aguarde um minuto e tente de novo.')
    }

    try {
      const raw = await request.text()
      if (raw.length > MAX_BODY_BYTES) {
        return rejected(origin, 413, 'Imagem muito grande. Tire outra foto.')
      }
      const verdict = await handleVerifyPhoto(env.GEMINI_API_KEY || '', JSON.parse(raw))
      return jsonResponse(origin, 200, verdict)
    } catch (err) {
      const detail = err instanceof Error ? err.message : 'erro desconhecido'
      return jsonResponse(origin, 200, {
        approved: false,
        confidence: 0.1,
        unavailable: true,
        message: `Falha na verificação Gemini: ${detail}`,
      })
    }
  },
}