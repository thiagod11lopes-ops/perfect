import { hasApi, apiBase } from './apiConfig'
import { getAccountApiToken } from './cloud'
import { CURRENT_SEASON } from '../data/seasons'
import { nicknameFormatError } from '../data/nickname'

export type LeaderboardBoard = 'total' | 'season'

export type LeaderboardEntry = {
  rank: number
  uid: string
  nickname: string
  totalCoins: number
  seasonCoins: number
  seasonId: string
}

export type LeaderboardMe = LeaderboardEntry & { inTop: boolean }

export type LeaderboardResponse = {
  ok: boolean
  board: LeaderboardBoard
  seasonId: string
  entries: LeaderboardEntry[]
  me: LeaderboardMe | null
  error?: string
}

type LocalStore = {
  nicknames: Record<string, string>
  board: Record<
    string,
    {
      nickname: string
      nicknameNorm: string
      totalCoins: number
      seasonCoins: number
      seasonId: string
    }
  >
}

const LOCAL_KEY = 'zero-ao-topo-leaderboard-dev-v1'

function readLocal(): LocalStore {
  try {
    const raw = localStorage.getItem(LOCAL_KEY)
    if (!raw) return { nicknames: {}, board: {} }
    return JSON.parse(raw) as LocalStore
  } catch {
    return { nicknames: {}, board: {} }
  }
}

function writeLocal(store: LocalStore) {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(store))
  } catch {
    /* ignore */
  }
}

function localUid() {
  return 'local-dev'
}

async function authHeaders(): Promise<Record<string, string>> {
  const token = await getAccountApiToken()
  return token ? { Authorization: `Bearer ${token}` } : {}
}

function endpoint(path: string) {
  const base = apiBase()
  return base ? `${base}${path}` : `/api${path}`
}

/** Sem Firebase Functions: mock local (dev/testes). */
function isLocalLeaderboardMock() {
  return !hasApi()
}

export async function checkNicknameAvailability(nickname: string): Promise<{
  ok: boolean
  available: boolean
  error?: string
  yours?: boolean
}> {
  const format = nicknameFormatError(nickname)
  if (format) return { ok: false, available: false, error: format }

  if (isLocalLeaderboardMock()) {
    const store = readLocal()
    const norm = nickname.trim().normalize('NFC').toLowerCase()
    const owner = store.nicknames[norm]
    if (!owner || owner === localUid()) {
      return { ok: true, available: true, yours: owner === localUid() }
    }
    return { ok: true, available: false, error: 'Este apelido já está em uso.' }
  }

  try {
    const headers = await authHeaders()
    const res = await fetch(
      `${endpoint('/nickname/check')}?nickname=${encodeURIComponent(nickname.trim())}`,
      { headers },
    )
    const data = (await res.json()) as {
      ok?: boolean
      available?: boolean
      error?: string
      yours?: boolean
    }
    return {
      ok: data.ok !== false,
      available: Boolean(data.available),
      error: data.error,
      yours: data.yours,
    }
  } catch {
    return { ok: false, available: false, error: 'Não foi possível verificar o apelido.' }
  }
}

export async function claimNicknameRemote(nickname: string): Promise<{
  ok: boolean
  nickname?: string
  error?: string
  already?: boolean
  existingNickname?: string
}> {
  const format = nicknameFormatError(nickname)
  if (format) return { ok: false, error: format }

  if (isLocalLeaderboardMock()) {
    const store = readLocal()
    const display = nickname.trim().normalize('NFC')
    const norm = display.toLowerCase()
    const mine = store.board[localUid()]
    if (mine?.nicknameNorm && mine.nicknameNorm !== norm) {
      return {
        ok: false,
        error: 'Você já escolheu um apelido. Ele não pode ser trocado.',
        existingNickname: mine.nickname,
      }
    }
    if (mine?.nicknameNorm === norm) {
      return { ok: true, nickname: mine.nickname, already: true }
    }
    const owner = store.nicknames[norm]
    if (owner && owner !== localUid()) {
      return { ok: false, error: 'Este apelido já está em uso.' }
    }
    store.nicknames[norm] = localUid()
    store.board[localUid()] = {
      nickname: display,
      nicknameNorm: norm,
      totalCoins: mine?.totalCoins ?? 0,
      seasonCoins: mine?.seasonCoins ?? 0,
      seasonId: CURRENT_SEASON.id,
    }
    writeLocal(store)
    return { ok: true, nickname: display }
  }

  try {
    const auth = await authHeaders()
    if (!auth.Authorization) {
      return { ok: false, error: 'Entre com e-mail ou Google para escolher o apelido.' }
    }
    const res = await fetch(endpoint('/nickname/claim'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...auth },
      body: JSON.stringify({ nickname: nickname.trim() }),
    })
    const data = (await res.json()) as {
      ok?: boolean
      nickname?: string
      error?: string
      already?: boolean
      existingNickname?: string
    }
    return {
      ok: Boolean(data.ok),
      nickname: data.nickname,
      error: data.error,
      already: data.already,
      existingNickname: data.existingNickname,
    }
  } catch {
    return { ok: false, error: 'Não foi possível reservar o apelido.' }
  }
}

/** Apelido já reservado na conta logada (se houver). */
export async function fetchMyNicknameRemote(): Promise<{ ok: boolean; nickname?: string; error?: string }> {
  if (isLocalLeaderboardMock()) {
    const mine = readLocal().board[localUid()]
    return mine?.nickname ? { ok: true, nickname: mine.nickname } : { ok: true }
  }
  try {
    const board = await fetchLeaderboardRemote('total', 1)
    if (!board.ok) return { ok: false, error: board.error }
    const nick = board.me?.nickname?.trim()
    return nick ? { ok: true, nickname: nick } : { ok: true }
  } catch {
    return { ok: false, error: 'Não foi possível carregar o apelido da conta.' }
  }
}

export async function syncLeaderboardRemote(scores: {
  totalCoins: number
  seasonCoins: number
  seasonId?: string
}): Promise<{ ok: boolean; error?: string }> {
  if (isLocalLeaderboardMock()) {
    const store = readLocal()
    const mine = store.board[localUid()]
    if (!mine?.nicknameNorm) return { ok: false, error: 'Defina um apelido antes.' }
    mine.totalCoins = Math.max(0, Math.floor(scores.totalCoins) || 0)
    mine.seasonCoins = Math.max(0, Math.floor(scores.seasonCoins) || 0)
    mine.seasonId = scores.seasonId || CURRENT_SEASON.id
    writeLocal(store)
    return { ok: true }
  }

  try {
    const auth = await authHeaders()
    if (!auth.Authorization) return { ok: false, error: 'Sem sessão.' }
    const res = await fetch(endpoint('/leaderboard/sync'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...auth },
      body: JSON.stringify({
        totalCoins: scores.totalCoins,
        seasonCoins: scores.seasonCoins,
        seasonId: scores.seasonId || CURRENT_SEASON.id,
      }),
    })
    const data = (await res.json()) as { ok?: boolean; error?: string }
    return { ok: Boolean(data.ok), error: data.error }
  } catch {
    return { ok: false, error: 'Falha ao sincronizar ranking.' }
  }
}

export async function purgeLeaderboardRemote(): Promise<{ ok: boolean; error?: string }> {
  if (isLocalLeaderboardMock()) {
    const store = readLocal()
    const mine = store.board[localUid()]
    if (mine?.nicknameNorm) delete store.nicknames[mine.nicknameNorm]
    delete store.board[localUid()]
    writeLocal(store)
    return { ok: true }
  }
  try {
    const headers = await authHeaders()
    if (!headers.Authorization) return { ok: false, error: 'Sem sessão.' }
    const res = await fetch(endpoint('/leaderboard/me'), { method: 'DELETE', headers })
    const data = (await res.json()) as { ok?: boolean; error?: string }
    return { ok: Boolean(data.ok), error: data.error }
  } catch {
    return { ok: false, error: 'Falha ao limpar ranking.' }
  }
}

export async function fetchLeaderboardRemote(
  board: LeaderboardBoard,
  limit = 50,
): Promise<LeaderboardResponse> {
  if (isLocalLeaderboardMock()) {
    const store = readLocal()
    const rows = Object.entries(store.board).map(([uid, row]) => ({
      uid,
      nickname: row.nickname,
      totalCoins: row.totalCoins,
      seasonCoins: row.seasonCoins,
      seasonId: row.seasonId,
    }))
    rows.sort((a, b) =>
      board === 'season' ? b.seasonCoins - a.seasonCoins : b.totalCoins - a.totalCoins,
    )
    const entries = rows.slice(0, limit).map((r, i) => ({
      rank: i + 1,
      ...r,
    }))
    const meRow = store.board[localUid()]
    let me: LeaderboardMe | null = null
    if (meRow?.nicknameNorm) {
      const idx = rows.findIndex((r) => r.uid === localUid())
      me = {
        rank: idx >= 0 ? idx + 1 : rows.length + 1,
        uid: localUid(),
        nickname: meRow.nickname,
        totalCoins: meRow.totalCoins,
        seasonCoins: meRow.seasonCoins,
        seasonId: meRow.seasonId,
        inTop: idx >= 0 && idx < limit,
      }
    }
    return { ok: true, board, seasonId: CURRENT_SEASON.id, entries, me }
  }

  try {
    const headers = await authHeaders()
    const res = await fetch(
      `${endpoint('/leaderboard')}?board=${board}&limit=${limit}`,
      { headers },
    )
    const data = (await res.json()) as LeaderboardResponse
    if (!data?.ok) {
      return {
        ok: false,
        board,
        seasonId: CURRENT_SEASON.id,
        entries: [],
        me: null,
        error: data?.error || 'Não foi possível carregar o ranking.',
      }
    }
    return data
  } catch {
    return {
      ok: false,
      board,
      seasonId: CURRENT_SEASON.id,
      entries: [],
      me: null,
      error: 'Não foi possível carregar o ranking.',
    }
  }
}
