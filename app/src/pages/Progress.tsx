import { useEffect } from 'react'
import { PageCoinsChip } from '../components/CoinsDisplay'
import { ProgressPhotosEditor } from '../components/ProgressPhotosEditor'
import {
  countCyclePhotos,
  currentCycleProgress,
  emptyCycleProgress,
  type ProgressPoseId,
} from '../data/progressCycle'
import { useAppClock } from '../hooks/useAppClock'
import { useApp } from '../store/AppContext'
import { formatShortDate, parseISODate } from '../utils/dates'

export function Progress() {
  const { state, dispatch } = useApp()
  const { ctx } = useAppClock()
  const cycle = currentCycleProgress(state.progressCycles, state.startDate)
  const photoCount = countCyclePhotos(cycle.photos)
  const pastCycles = (state.progressCycles ?? [])
    .filter((c) => c.startDate !== state.startDate)
    .slice()
    .reverse()

  useEffect(() => {
    const hasCurrent = (state.progressCycles ?? []).some((c) => c.startDate === state.startDate)
    if (hasCurrent) return
    dispatch({
      type: 'UPSERT_CYCLE_PROGRESS',
      cycle: emptyCycleProgress(Math.max(1, (state.progressCycles?.length ?? 0) + 1), state.startDate),
    })
  }, [dispatch, state.progressCycles, state.startDate])

  const patchCurrent = (patch: Partial<typeof cycle>) => {
    dispatch({
      type: 'UPSERT_CYCLE_PROGRESS',
      cycle: {
        ...cycle,
        ...patch,
        cycle: cycle.cycle || 1,
        startDate: state.startDate,
      },
    })
  }

  return (
    <div className="stack fade-in">
      <header className="stack-sm">
        <div className="page-eyebrow-row">
          <p className="eyebrow">Registro da evolução</p>
          <PageCoinsChip />
        </div>
        <h1 className="display h1">Progresso e fotos</h1>
        <p className="muted">
          Peso ao fim dos 28 dias e fotos de evolução (opcionais). Tudo só neste aparelho.
        </p>
      </header>

      <section className="card stack">
        <p className="eyebrow">Ciclo atual · dia {ctx.day}/28</p>
        <p className="muted" style={{ margin: 0 }}>
          Início: {formatShortDate(parseISODate(state.startDate))}
        </p>
        <div className="grid-2">
          <div className="card soft stack-sm">
            <p className="eyebrow">Peso inicial</p>
            <h2 className="display h2" style={{ fontSize: '1.8rem', margin: 0 }}>
              {state.profile.weight || '—'} kg
            </h2>
          </div>
          <div className="card soft stack-sm">
            <p className="eyebrow">Peso final (28 dias)</p>
            <div className="field" style={{ margin: 0 }}>
              <label htmlFor="cycle-weight-final">Após o ciclo</label>
              <input
                id="cycle-weight-final"
                value={cycle.weightFinal}
                onChange={(e) => patchCurrent({ weightFinal: e.target.value })}
                placeholder="Ex: 72.4"
                inputMode="decimal"
              />
            </div>
          </div>
        </div>
      </section>

      <section className="card stack">
        <div className="row-between">
          <p className="eyebrow" style={{ margin: 0 }}>
            Fotos deste ciclo
          </p>
          <span className="muted">{photoCount}/4</span>
        </div>
        <ProgressPhotosEditor
          photos={cycle.photos}
          onChange={(photos) => patchCurrent({ photos })}
        />
      </section>

      {pastCycles.length > 0 ? (
        <section className="card stack">
          <p className="eyebrow">Ciclos anteriores</p>
          {pastCycles.map((c) => (
            <article key={`${c.cycle}-${c.startDate}`} className="card soft stack-sm">
              <div className="row-between">
                <strong>Ciclo {c.cycle}</strong>
                <span className="muted">{formatShortDate(parseISODate(c.startDate))}</span>
              </div>
              <p style={{ margin: 0 }}>
                Peso final: <strong>{c.weightFinal.trim() || '—'}</strong>
                {c.weightFinal.trim() ? ' kg' : ''}
                {' · '}
                Fotos: {countCyclePhotos(c.photos)}/4
              </p>
              {countCyclePhotos(c.photos) > 0 ? (
                <div className="progress-photos-grid progress-photos-grid--readonly">
                  {(Object.entries(c.photos) as [ProgressPoseId, string][]).map(([id, src]) =>
                    src ? (
                      <div key={id} className="progress-photo-slot">
                        <img className="progress-photo-readonly" src={src} alt="" />
                      </div>
                    ) : null,
                  )}
                </div>
              ) : null}
            </article>
          ))}
        </section>
      ) : null}
    </div>
  )
}
