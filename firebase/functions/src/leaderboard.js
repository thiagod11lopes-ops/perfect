/**
 * Apelidos únicos + placares (total e temporada).
 * Só o Admin SDK grava; o cliente chama os endpoints HTTP.
 */
import { FieldValue } from 'firebase-admin/firestore'

export const CURRENT_SEASON_ID = '2026-ano-novo'
export const LEADERBOARD_TOP = 50
export const RANKING_COIN_CAP = 80_000

const NICKNAME_MIN = 3
const NICKNAME_MAX = 16
const NICK_RE = /^[a-zA-Z0-9_\u00C0-\u024F]+$/u

export function normalizeNickname(raw) {
  return String(raw ?? '')
    .trim()
    .normalize('NFC')
    .toLowerCase()
}

export function displayNickname(raw) {
  return String(raw ?? '')
    .trim()
    .normalize('NFC')
}

export function nicknameFormatError(raw) {
  const display = displayNickname(raw)
  if (display.length < NICKNAME_MIN) return `Apelido com pelo menos ${NICKNAME_MIN} caracteres.`
  if (display.length > NICKNAME_MAX) return `Apelido com no máximo ${NICKNAME_MAX} caracteres.`
  if (/\s/.test(display)) return 'Apelido sem espaços. Use _ se quiser separar.'
  if (!NICK_RE.test(display)) return 'Use só letras, números e underscore (_).'
  return null
}

function clampCoins(n) {
  const v = Math.floor(Number(n) || 0)
  if (!Number.isFinite(v) || v < 0) return 0
  return Math.min(RANKING_COIN_CAP, v)
}

export async function checkNicknameAvailable(db, nickname, uid) {
  const err = nicknameFormatError(nickname)
  if (err) return { ok: false, available: false, error: err }
  const norm = normalizeNickname(nickname)
  const snap = await db.doc(`nicknames/${norm}`).get()
  if (!snap.exists) return { ok: true, available: true }
  const owner = snap.data()?.uid
  if (uid && owner === uid) return { ok: true, available: true, yours: true }
  return { ok: true, available: false, error: 'Este apelido já está em uso.' }
}

export async function claimNickname(db, uid, nickname) {
  const err = nicknameFormatError(nickname)
  if (err) return { ok: false, error: err }
  const display = displayNickname(nickname)
  const norm = normalizeNickname(nickname)
  const nickRef = db.doc(`nicknames/${norm}`)
  const userRef = db.doc(`leaderboard/${uid}`)

  try {
    return await db.runTransaction(async (tx) => {
      const [nickSnap, userSnap] = await Promise.all([tx.get(nickRef), tx.get(userRef)])
      if (userSnap.exists) {
        const prev = userSnap.data() || {}
        if (prev.nicknameNorm && prev.nicknameNorm !== norm) {
          return {
            ok: false,
            error: 'Você já escolheu um apelido. Ele não pode ser trocado.',
            existingNickname: prev.nickname || '',
          }
        }
        if (prev.nicknameNorm === norm) {
          return { ok: true, nickname: prev.nickname || display, already: true }
        }
      }
      if (nickSnap.exists) {
        const owner = nickSnap.data()?.uid
        if (owner && owner !== uid) {
          return { ok: false, error: 'Este apelido já está em uso.' }
        }
      }
      tx.set(
        nickRef,
        { uid, nickname: display, createdAt: FieldValue.serverTimestamp() },
        { merge: true },
      )
      tx.set(
        userRef,
        {
          uid,
          nickname: display,
          nicknameNorm: norm,
          totalCoins: userSnap.exists ? clampCoins(userSnap.data()?.totalCoins) : 0,
          seasonId: userSnap.exists ? userSnap.data()?.seasonId || CURRENT_SEASON_ID : CURRENT_SEASON_ID,
          seasonCoins: userSnap.exists ? clampCoins(userSnap.data()?.seasonCoins) : 0,
          updatedAt: FieldValue.serverTimestamp(),
          hidden: false,
        },
        { merge: true },
      )
      return { ok: true, nickname: display }
    })
  } catch (e) {
    const detail = e instanceof Error ? e.message : 'erro'
    return { ok: false, error: `Não foi possível reservar o apelido (${detail}).` }
  }
}

/** Remove placar e libera o apelido (exclusão de conta / LGPD). */
export async function purgeLeaderboardUser(db, uid) {
  const userRef = db.doc(`leaderboard/${uid}`)
  const snap = await userRef.get()
  const norm = snap.exists ? snap.data()?.nicknameNorm : null
  const batch = db.batch()
  batch.delete(userRef)
  if (norm) batch.delete(db.doc(`nicknames/${norm}`))
  await batch.commit()
  return { ok: true }
}

export async function syncLeaderboardScores(db, uid, body) {
  const userRef = db.doc(`leaderboard/${uid}`)
  const snap = await userRef.get()
  if (!snap.exists || !snap.data()?.nicknameNorm) {
    return { ok: false, error: 'Defina um apelido antes de entrar no ranking.' }
  }
  const totalCoins = clampCoins(body.totalCoins)
  const seasonCoins = clampCoins(body.seasonCoins)
  const seasonId = String(body.seasonId || CURRENT_SEASON_ID).slice(0, 40)
  await userRef.set(
    {
      totalCoins,
      seasonCoins,
      seasonId,
      updatedAt: FieldValue.serverTimestamp(),
      hidden: false,
    },
    { merge: true },
  )
  return { ok: true, totalCoins, seasonCoins, seasonId }
}

function mapEntry(doc, rank) {
  const d = doc.data() || {}
  return {
    rank,
    uid: doc.id,
    nickname: d.nickname || '—',
    totalCoins: clampCoins(d.totalCoins),
    seasonCoins: clampCoins(d.seasonCoins),
    seasonId: d.seasonId || CURRENT_SEASON_ID,
  }
}

export async function fetchLeaderboard(db, opts) {
  const board = opts.board === 'season' ? 'season' : 'total'
  const limit = Math.min(LEADERBOARD_TOP, Math.max(1, Number(opts.limit) || LEADERBOARD_TOP))
  const uid = opts.uid || null

  let query
  if (board === 'season') {
    query = db
      .collection('leaderboard')
      .where('seasonId', '==', CURRENT_SEASON_ID)
      .orderBy('seasonCoins', 'desc')
      .limit(limit * 2)
  } else {
    query = db.collection('leaderboard').orderBy('totalCoins', 'desc').limit(limit * 2)
  }

  const topSnap = await query.get()
  const entries = topSnap.docs
    .filter((doc) => doc.data()?.hidden !== true && doc.data()?.nicknameNorm)
    .slice(0, limit)
    .map((doc, i) => mapEntry(doc, i + 1))

  let me = null
  if (uid) {
    const mine = await db.doc(`leaderboard/${uid}`).get()
    if (mine.exists && mine.data()?.nicknameNorm && mine.data()?.hidden !== true) {
      const data = mine.data() || {}
      const myScore = board === 'season' ? clampCoins(data.seasonCoins) : clampCoins(data.totalCoins)
      let rank = entries.find((e) => e.uid === uid)?.rank ?? null
      if (rank == null) {
        let aboveQuery
        if (board === 'season') {
          aboveQuery = db
            .collection('leaderboard')
            .where('seasonId', '==', CURRENT_SEASON_ID)
            .where('seasonCoins', '>', myScore)
        } else {
          aboveQuery = db.collection('leaderboard').where('totalCoins', '>', myScore)
        }
        const countSnap = await aboveQuery.count().get()
        rank = (countSnap.data().count || 0) + 1
      }
      me = {
        rank,
        uid,
        nickname: data.nickname || '—',
        totalCoins: clampCoins(data.totalCoins),
        seasonCoins: clampCoins(data.seasonCoins),
        seasonId: data.seasonId || CURRENT_SEASON_ID,
        inTop: entries.some((e) => e.uid === uid),
      }
    }
  }

  return {
    ok: true,
    board,
    seasonId: CURRENT_SEASON_ID,
    entries,
    me,
  }
}
