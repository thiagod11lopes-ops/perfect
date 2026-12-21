import { bandLabel } from '../data/dailyChallenges'
import { publicUrl } from '../utils/publicUrl'
import { CoinIcon } from './CoinIcon'
import { DayChallengeBackArt } from './DayChallengeBackArt'
import { DeckBriefText } from './DeckBriefText'
import { PhotoCapture } from './PhotoCapture'
import { SpecialCardMemoryMatch } from './SpecialCardMemoryMatch'

/**
 * Cartas de exemplo do tour: mesmas classes e componentes do baralho e dos modais do app.
 * Verso = carta no baralho; frente = carta aberta.
 */

const noop = () => undefined

/** Carta comum de água no baralho (verso). */
export function CommonCardBack() {
  return (
    <div className="deck-card is-back">
      <div className="deck-card-shell">
        <div className="deck-card-back">
          <div className="deck-back-pattern" />
          <span className="deck-back-logo" aria-hidden>
            <img src={publicUrl('/logo.jpg?v=perfect-circle-20261209')} alt="" />
          </span>
          <span className="deck-back-label">Água · 300 ml</span>
          <span className="deck-live-schedule">
            <span className="deck-live-title deck-live-time">06:00</span>
          </span>
          <span className="deck-back-coins">
            <span>+10</span>
            <CoinIcon size={12} />
          </span>
        </div>
      </div>
    </div>
  )
}

/** Carta comum de água aberta (modal da carta). */
export function CommonCardFront() {
  return (
    <div className="deck-modal-face deck-modal-front">
      <div className="deck-modal-glow" aria-hidden />
      <header className="deck-modal-head">
        <div>
          <p className="eyebrow">{bandLabel.manha} · Carta 01 · agua</p>
          <h2 className="display h2 deck-modal-title">Água · 300 ml</h2>
        </div>
        <button type="button" className="deck-modal-close" tabIndex={-1}>
          ✕
        </button>
      </header>
      <div className="deck-modal-scroll">
        <section className="deck-brief" aria-label="O que fazer">
          <p className="deck-brief__eyebrow">O que fazer</p>
          <DeckBriefText text="Tire foto do recipiente mostrando a água" />
        </section>
        <div className="deck-modal-meta">
          <div className="day-card-coins">
            <CoinIcon />
            <strong>10</strong>
            <span>moedinhas</span>
          </div>
          <div className="day-timer">
            <div className="row-between" style={{ marginBottom: '0.3rem' }}>
              <span className="muted" style={{ fontSize: '0.75rem' }}>
                Janela 06:00 – 08:00
              </span>
              <strong>01:42:10</strong>
            </div>
            <div className="progress-track">
              <div className="progress-fill" style={{ width: '14%' }} />
            </div>
            <p className="muted" style={{ margin: '0.3rem 0 0', fontSize: '0.7rem' }}>
              Só nesta janela da rotina · fora = Carta Perdida
            </p>
          </div>
        </div>
        <div className="deck-modal-main">
          <PhotoCapture
            scene="water"
            disabled={false}
            preview={null}
            verifyStatus="idle"
            verifyMessage=""
            onCapture={noop}
            onRetake={noop}
          />
        </div>
      </div>
    </div>
  )
}

/** Carta-estrela (jogo da memória) no baralho (verso). */
export function StarCardBack() {
  return (
    <div className="deck-card is-back is-special is-day-challenge deck-card--star-row">
      <div className="deck-card-shell">
        <div className="deck-card-back">
          <div className="deck-back-pattern" />
          <DayChallengeBackArt />
          <span className="deck-back-label is-day-challenge-label">Moedas extras</span>
          <span className="deck-star-limit-block">
            <span className="deck-star-limit-label">Tempo Limite</span>
            <span className="deck-star-countdown">03:12:45</span>
          </span>
          <span className="deck-back-coins">
            <span>+10</span>
            <CoinIcon size={12} />
          </span>
        </div>
      </div>
    </div>
  )
}

/** Carta-estrela do jogo da memória aberta (escolha de nível). */
export function StarCardFront() {
  return (
    <div className="game-card-modal-panel game-card-modal-panel--game game-card-modal-panel--neonophis game-card-modal-panel--memory-match">
      <header className="game-card-modal-head">
        <div className="game-card-modal-copy">
          <p className="eyebrow game-card-modal-eyebrow">Carta 01 · especial</p>
          <h2 className="display h2 game-card-modal-title">Memória do treino</h2>
        </div>
        <div className="game-card-modal-coins" aria-label="120 moedinhas">
          <CoinIcon />
          <strong>120</strong>
        </div>
        <div className="game-card-modal-actions">
          <button type="button" className="game-card-modal-close" tabIndex={-1} aria-label="Fechar">
            ✕
          </button>
        </div>
      </header>
      <div className="game-card-modal-body game-card-modal-body--game">
        <SpecialCardMemoryMatch phase="intro" onPhaseChange={noop} onWin={noop} />
      </div>
    </div>
  )
}
