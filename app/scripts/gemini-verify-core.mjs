/** Núcleo compartilhado: Vite middleware e referência para o Worker. */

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

/**
 * @param {string} apiKey
 * @param {{ mode: string, photoDataUrl: string, challengeTitle?: string, mealTitle?: string, expectedItems?: Array<{name:string,amount?:string}>, waterMl?: number }} body
 */
export async function handleVerifyPhoto(apiKey, body) {
  if (!apiKey || apiKey.length < 8) {
    return {
      approved: false,
      confidence: 0,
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
