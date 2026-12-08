/**
 * API HTTP do app "Desafio do Zero ao Topo" (Firebase Functions, 2ª geração).
 *
 *  GET  /time           horário do servidor (anti relógio adulterado)
 *  POST /verify-photo   verificação de foto com Gemini, exige login (inclusive anônimo)
 *                       e aplica limite diário POR USUÁRIO e um teto global diário.
 *  GET  /nickname/check · POST /nickname/claim · POST /leaderboard/sync · GET /leaderboard
 *
 * Conta (e-mail/senha, Google), backup e exclusão de conta ficam direto no Firebase
 * Auth/Firestore (ver firestore.rules); não passam por aqui.
 */
import { onRequest } from 'firebase-functions/v2/https'
import { defineSecret, defineString } from 'firebase-functions/params'
import { initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { FieldValue, getFirestore } from 'firebase-admin/firestore'
import { handleVerifyPhoto } from './gemini-core.js'
import {
  checkNicknameAvailable,
  claimNickname,
  fetchLeaderboard,
  purgeLeaderboardUser,
  syncLeaderboardScores,
} from './leaderboard.js'

initializeApp()

const GEMINI_API_KEY = defineSecret('GEMINI_API_KEY')
const ALLOWED_ORIGINS = defineString('ALLOWED_ORIGINS', {
  default:
    'https://thiagod11lopes-ops.github.io,http://localhost:5173,http://localhost:5174,http://127.0.0.1:5173,http://127.0.0.1:5174,https://localhost,http://localhost,capacitor://localhost',
})
const DAILY_VERIFY_LIMIT = defineString('DAILY_VERIFY_LIMIT', { default: '80' })
const DAILY_GLOBAL_LIMIT = defineString('DAILY_GLOBAL_LIMIT', { default: '3000' })

const MAX_BODY_BYTES = 2 * 1024 * 1024

/** Dia do limite em horário de Brasília (UTC-3), para virar à meia-noite local. */
export function dayKey(now = Date.now()) {
  return new Date(now - 3 * 3_600_000).toISOString().slice(0, 10)
}

function applyCors(req, res) {
  const origin = req.get('Origin')
  const allowed = ALLOWED_ORIGINS.value()
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  if (origin && allowed.includes(origin)) {
    res.set('Access-Control-Allow-Origin', origin)
    res.set('Vary', 'Origin')
    res.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
    res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization')
    res.set('Access-Control-Max-Age', '86400')
    return true
  }
  return !origin // chamadas sem Origin (testes, curl) passam; navegador de origem estranha não
}

async function authenticate(req) {
  const m = /^Bearer (.+)$/.exec(req.get('Authorization') || '')
  if (!m) return null
  try {
    const decoded = await getAuth().verifyIdToken(m[1])
    const provider = decoded.firebase?.sign_in_provider || ''
    return {
      uid: decoded.uid,
      anonymous: provider === 'anonymous',
      emailVerified: decoded.email_verified === true,
    }
  } catch {
    return null
  }
}

/** Soma 1 ao uso do usuário e ao global; devolve false se algum limite já foi atingido. */
export async function consumeQuota(db, uid, day, userLimit, globalLimit) {
  const userRef = db.doc(`quota/${uid}_${day}`)
  const globalRef = db.doc(`quota/global_${day}`)
  return db.runTransaction(async (tx) => {
    const [u, g] = await Promise.all([tx.get(userRef), tx.get(globalRef)])
    const used = u.exists ? (u.data().count ?? 0) : 0
    const total = g.exists ? (g.data().count ?? 0) : 0
    if (used >= userLimit || total >= globalLimit) return false
    tx.set(userRef, { count: FieldValue.increment(1), uid, day }, { merge: true })
    tx.set(globalRef, { count: FieldValue.increment(1), day }, { merge: true })
    return true
  })
}

const unavailable = (message) => ({ approved: false, confidence: 0, unavailable: true, message })

export const api = onRequest(
  { region: 'us-central1', secrets: [GEMINI_API_KEY], timeoutSeconds: 60, memory: '512MiB', maxInstances: 10 },
  async (req, res) => {
    if (!applyCors(req, res)) {
      res.status(403).json({ ok: false, error: 'Origem não autorizada.' })
      return
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end()
      return
    }

    const path = req.path.replace(/\/+$/, '') || '/'

    if (path === '/time' && req.method === 'GET') {
      res.set('Cache-Control', 'no-store')
      res.json({ ok: true, now: Date.now() })
      return
    }

    if (path === '/verify-photo' && req.method === 'POST') {
      try {
        const user = await authenticate(req)
        if (!user) {
          res.status(401).json({ ...unavailable('Sessão expirada. Entre novamente.'), ok: false })
          return
        }
        const size = req.rawBody ? req.rawBody.length : 0
        if (size > MAX_BODY_BYTES) {
          res.status(413).json({ approved: false, confidence: 0, message: 'Imagem muito grande. Tire outra foto.' })
          return
        }
        const allowed = await consumeQuota(
          getFirestore(),
          user.uid,
          dayKey(),
          Number(DAILY_VERIFY_LIMIT.value()) || 80,
          Number(DAILY_GLOBAL_LIMIT.value()) || 3000,
        )
        if (!allowed) {
          res
            .status(429)
            .json(unavailable('Limite diário de verificações atingido. Suas fotos serão conferidas amanhã.'))
          return
        }
        const verdict = await handleVerifyPhoto(GEMINI_API_KEY.value(), req.body || {})
        res.status(200).json(verdict)
      } catch (err) {
        const detail = err instanceof Error ? err.message : 'erro desconhecido'
        res.status(200).json(unavailable(`Falha na verificação Gemini: ${detail}`))
      }
      return
    }

    const db = () => getFirestore()

    if (path === '/nickname/check' && (req.method === 'GET' || req.method === 'POST')) {
      try {
        const user = await authenticate(req)
        const nickname =
          req.method === 'GET' ? String(req.query.nickname || '') : String(req.body?.nickname || '')
        const result = await checkNicknameAvailable(db(), nickname, user?.uid)
        res.status(200).json(result)
      } catch (err) {
        const detail = err instanceof Error ? err.message : 'erro'
        res.status(500).json({ ok: false, available: false, error: detail })
      }
      return
    }

    if (path === '/nickname/claim' && req.method === 'POST') {
      try {
        const user = await authenticate(req)
        if (!user || user.anonymous) {
          res.status(401).json({ ok: false, error: 'Entre com e-mail ou Google para escolher o apelido.' })
          return
        }
        const result = await claimNickname(db(), user.uid, String(req.body?.nickname || ''))
        res.status(result.ok ? 200 : 409).json(result)
      } catch (err) {
        const detail = err instanceof Error ? err.message : 'erro'
        res.status(500).json({ ok: false, error: detail })
      }
      return
    }

    if (path === '/leaderboard/sync' && req.method === 'POST') {
      try {
        const user = await authenticate(req)
        if (!user || user.anonymous) {
          res.status(401).json({ ok: false, error: 'Entre com e-mail ou Google para atualizar o ranking.' })
          return
        }
        const result = await syncLeaderboardScores(db(), user.uid, req.body || {})
        res.status(result.ok ? 200 : 400).json(result)
      } catch (err) {
        const detail = err instanceof Error ? err.message : 'erro'
        res.status(500).json({ ok: false, error: detail })
      }
      return
    }

    if (path === '/leaderboard/me' && req.method === 'DELETE') {
      try {
        const user = await authenticate(req)
        if (!user || user.anonymous) {
          res.status(401).json({ ok: false, error: 'Sessão expirada.' })
          return
        }
        const result = await purgeLeaderboardUser(db(), user.uid)
        res.status(200).json(result)
      } catch (err) {
        const detail = err instanceof Error ? err.message : 'erro'
        res.status(500).json({ ok: false, error: detail })
      }
      return
    }

    if (path === '/leaderboard' && req.method === 'GET') {
      try {
        const user = await authenticate(req)
        const board = String(req.query.board || 'total')
        const limit = Number(req.query.limit) || 50
        const result = await fetchLeaderboard(db(), { board, limit, uid: user?.uid })
        res.set('Cache-Control', 'no-store')
        res.status(200).json(result)
      } catch (err) {
        const detail = err instanceof Error ? err.message : 'erro'
        res.status(500).json({ ok: false, error: detail })
      }
      return
    }

    res.status(404).json({ ok: false, error: 'Não encontrado.' })
  },
)
