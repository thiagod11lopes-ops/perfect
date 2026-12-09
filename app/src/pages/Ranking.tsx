import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { PageCoinsChip } from '../components/CoinsDisplay'
import { PRIZE_CONFIG } from '../data/prize'
import { CURRENT_SEASON } from '../data/seasons'
import { nicknameFormatError } from '../data/nickname'
import { rankingScores } from '../data/rankingScores'
import { useAppBase } from '../hooks/useAppBase'
import { useApp } from '../store/AppContext'
import { formatCoins } from '../utils/format'
import {
  checkNicknameAvailability,
  claimNicknameRemote,
  fetchLeaderboardRemote,
  syncLeaderboardRemote,
  type LeaderboardBoard,
  type LeaderboardEntry,
  type LeaderboardMe,
} from '../utils/leaderboardApi'
import { hasApi } from '../utils/apiConfig'
import { PrizeCard } from './Prize'

const TOP_N = 50

type RankingTab = 'feitos' | LeaderboardBoard

export function Ranking() {
  const { state, dispatch } = useApp()
  const { path } = useAppBase()
  const [tab, setTab] = useState<RankingTab>('season')
  const [entries, setEntries] = useState<LeaderboardEntry[]>([])
  const [me, setMe] = useState<LeaderboardMe | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [draftNick, setDraftNick] = useState(state.profile.nickname || '')
  const [nickMsg, setNickMsg] = useState('')
  const [nickBusy, setNickBusy] = useState(false)
  const [nickCheck, setNickCheck] = useState<'idle' | 'checking' | 'ok' | 'bad'>('idle')

  const needsNickname = !state.profile.nickname?.trim()
  const scores = rankingScores(state)
  const board: LeaderboardBoard = tab === 'feitos' ? 'season' : tab
  const prizes = useMemo(
    () => [...state.prizes].sort((a, b) => b.earnedAt.localeCompare(a.earnedAt)),
    [state.prizes],
  )

  const reload = useCallback(async () => {
    setLoading(true)
    setError('')
    if (state.profile.nickname?.trim()) {
      await syncLeaderboardRemote(scores)
    }
    const res = await fetchLeaderboardRemote(board, TOP_N)
    setLoading(false)
    if (!res.ok) {
      setError(res.error || 'Não foi possível carregar o ranking.')
      setEntries([])
      setMe(null)
      return
    }
    setEntries(res.entries)
    setMe(res.me)
  }, [board, scores, state.profile.nickname])

  useEffect(() => {
    if (tab === 'feitos') return
    void reload()
  }, [tab]) // eslint-disable-line react-hooks/exhaustive-deps -- reload on board change; scores sync inside

  useEffect(() => {
    if (!needsNickname) return
    const format = nicknameFormatError(draftNick)
    if (format) {
      setNickCheck('idle')
      setNickMsg(format)
      return
    }
    setNickCheck('checking')
    setNickMsg('')
    const t = window.setTimeout(() => {
      void checkNicknameAvailability(draftNick).then((r) => {
        if (r.available) {
          setNickCheck('ok')
          setNickMsg('Apelido disponível.')
        } else {
          setNickCheck('bad')
          setNickMsg(r.error || 'Apelido indisponível.')
        }
      })
    }, 450)
    return () => window.clearTimeout(t)
  }, [draftNick, needsNickname])

  const claimExisting = async () => {
    if (nickCheck !== 'ok') return
    setNickBusy(true)
    const claimed = await claimNicknameRemote(draftNick)
    setNickBusy(false)
    if (!claimed.ok) {
      setNickCheck('bad')
      setNickMsg(claimed.error || 'Falha ao reservar.')
      return
    }
    dispatch({
      type: 'PATCH_PROFILE',
      patch: { nickname: claimed.nickname || draftNick.trim() },
    })
    setNickMsg('')
    void reload()
  }

  return (
    <div className="stack fade-in ranking-page">
      <header className="page-eyebrow-row">
        <h1 className="display h1" style={{ margin: 0 }}>
          Ranking
        </h1>
        <PageCoinsChip />
      </header>

      {needsNickname ? (
        <section className="card stack" data-nickname-gate>
          <p className="eyebrow">Apelido obrigatório</p>
          <h2 className="display h2" style={{ margin: 0 }}>
            Escolha seu apelido
          </h2>
          <p className="muted" style={{ margin: 0 }}>
            Quem já estava no app precisa definir um apelido único para entrar no ranking. Não dá
            para trocar depois.
          </p>
          <div className={`field${nickCheck === 'bad' ? ' has-error' : ''}`}>
            <label htmlFor="ranking-nickname">Apelido</label>
            <input
              id="ranking-nickname"
              value={draftNick}
              onChange={(e) => setDraftNick(e.target.value)}
              placeholder="Ex.: TopoFit"
              maxLength={16}
              spellCheck={false}
              autoComplete="off"
            />
            {nickMsg ? (
              <p
                className={nickCheck === 'ok' ? 'muted' : 'field-error'}
                role={nickCheck === 'bad' ? 'alert' : undefined}
                style={{ margin: '0.3rem 0 0', fontSize: '0.8rem' }}
              >
                {nickCheck === 'checking' ? 'Verificando…' : nickMsg}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            className="btn btn-primary btn-block"
            disabled={nickBusy || nickCheck !== 'ok'}
            onClick={() => void claimExisting()}
          >
            {nickBusy ? 'Reservando…' : 'Confirmar apelido'}
          </button>
        </section>
      ) : (
        <>
          <section className="ranking-board-card" aria-label="Seu placar">
            <div className="ranking-board-card__top">
              <div className="ranking-board-card__meta">
                <p className="eyebrow" style={{ margin: 0 }}>
                  {tab === 'feitos'
                    ? 'Prêmios conquistados'
                    : tab === 'season'
                      ? CURRENT_SEASON.title
                      : 'Todas as temporadas'}
                </p>
                <p className="ranking-board-card__blurb">
                  {tab === 'feitos'
                    ? 'Recompensas liberadas ao finalizar o desafio com a meta de moedas.'
                    : `Top ${TOP_N} por moedas. Sua posição aparece mesmo fora do topo.${hasApi() ? '' : ' (modo local)'}`}
                </p>
              </div>
              {tab === 'feitos' ? (
                <div
                  className="ranking-board-card__rank"
                  aria-label={`${prizes.length} prêmio${prizes.length === 1 ? '' : 's'}`}
                >
                  <span className="ranking-board-card__rank-label">Feitos</span>
                  <strong>{prizes.length}</strong>
                </div>
              ) : me ? (
                <div className="ranking-board-card__rank" aria-label={`Posição atual #${me.rank}`}>
                  <span className="ranking-board-card__rank-label">Posição</span>
                  <strong>#{me.rank}</strong>
                  {!me.inTop ? (
                    <span className="ranking-board-card__rank-note">fora do top</span>
                  ) : null}
                </div>
              ) : null}
            </div>

            <div className="pill-tabs ranking-board-card__tabs" role="tablist" aria-label="Tipo de ranking">
              <button
                type="button"
                className={tab === 'feitos' ? 'active' : ''}
                onClick={() => setTab('feitos')}
              >
                Feitos
              </button>
              <button
                type="button"
                className={tab === 'season' ? 'active' : ''}
                onClick={() => setTab('season')}
              >
                Temporada
              </button>
              <button
                type="button"
                className={tab === 'total' ? 'active' : ''}
                onClick={() => setTab('total')}
              >
                Geral
              </button>
            </div>

            <p className="ranking-board-card__you">
              {tab === 'feitos' ? (
                <>
                  Você: <strong>@{state.profile.nickname}</strong>
                  <span>
                    {' · '}
                    {prizes.length === 0
                      ? 'nenhum prêmio ainda'
                      : `${prizes.length} prêmio${prizes.length === 1 ? '' : 's'} conquistado${prizes.length === 1 ? '' : 's'}`}
                  </span>
                </>
              ) : (
                <>
                  Você: <strong>@{state.profile.nickname}</strong>
                  <span>
                    {' · '}
                    {tab === 'season'
                      ? `${formatCoins(scores.seasonCoins)} na temporada`
                      : `${formatCoins(scores.totalCoins)} no total`}
                  </span>
                </>
              )}
            </p>
          </section>

          {tab === 'feitos' ? (
            <section className="stack ranking-feitos" aria-label="Prêmios de finalização">
              {prizes.length === 0 ? (
                <section className="card stack-sm">
                  <p className="eyebrow" style={{ margin: 0 }}>
                    Ainda sem feitos
                  </p>
                  <p className="muted" style={{ margin: 0 }}>
                    O prêmio ({PRIZE_CONFIG.title}) libera ao cruzar os 28 dias com a meta de moedas.
                    Quando você finalizar uma temporada, o código aparece aqui.
                  </p>
                  <Link to={path('/')} className="btn btn-ghost btn-sm" style={{ width: 'fit-content' }}>
                    Ir para as cartas de hoje
                  </Link>
                </section>
              ) : (
                prizes.map((p) => <PrizeCard key={p.code} prize={p} />)
              )}
            </section>
          ) : (
            <>
              {error ? (
                <p className="form-error" role="alert">
                  {error}
                </p>
              ) : null}

              <section className="card stack ranking-list" aria-busy={loading}>
                <div className="row-between">
                  <p className="eyebrow" style={{ margin: 0 }}>
                    Top {TOP_N}
                  </p>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    disabled={loading}
                    onClick={() => void reload()}
                  >
                    Atualizar
                  </button>
                </div>
                {loading ? (
                  <p className="muted">Carregando…</p>
                ) : entries.length === 0 ? (
                  <p className="muted">Ainda não há ninguém no placar. Seja o primeiro.</p>
                ) : (
                  <ol className="ranking-ol">
                    {entries.map((row) => {
                      const score = tab === 'season' ? row.seasonCoins : row.totalCoins
                      const isMe = me?.uid === row.uid
                      return (
                        <li
                          key={row.uid}
                          className={`ranking-row${isMe ? ' is-me' : ''}`}
                        >
                          <span className="ranking-pos">#{row.rank}</span>
                          <span className="ranking-nick">@{row.nickname}</span>
                          <span className="ranking-coins">{formatCoins(score)}</span>
                        </li>
                      )
                    })}
                  </ol>
                )}
              </section>

              {me && !me.inTop ? (
                <section className="card soft ranking-row is-me" aria-label="Sua posição">
                  <span className="ranking-pos">#{me.rank}</span>
                  <span className="ranking-nick">@{me.nickname}</span>
                  <span className="ranking-coins">
                    {formatCoins(tab === 'season' ? me.seasonCoins : me.totalCoins)}
                  </span>
                </section>
              ) : null}
            </>
          )}
        </>
      )}
    </div>
  )
}
