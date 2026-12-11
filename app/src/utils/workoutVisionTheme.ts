/**
 * Visual da tela de filmagem do WorkoutVision alinhado ao app (cartas, laranja, Bebas Neue / Manrope).
 * Aplicado de fora, no iframe same-origin, somente à tela "Film". Não altera lógica nem textos.
 */

export const WV_FONT_HREF =
  'https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Manrope:wght@400;500;600;700;800&display=swap'

const S = '.wv-experience .film-screen'

export const WV_THEME_CSS = `
html, body, .wv-experience { background: transparent !important; }
${S} {
  --perfect-orange: #f07000;
  --perfect-orange-hot: #ff8a1a;
  --perfect-line: rgba(255, 204, 102, 0.28);
  font-family: 'Manrope', system-ui, sans-serif;
  color: #f5f5f5;
}

/* Barra superior */
${S} .topbar { align-items: center; }
${S} .icon-btn {
  border: 1px solid rgba(255, 255, 255, 0.14) !important;
  background: rgba(255, 255, 255, 0.05) !important;
  color: #f5f5f5 !important;
}
${S} .pill {
  font-family: 'Manrope', system-ui, sans-serif !important;
  font-weight: 800 !important;
  font-size: 0.66rem !important;
  letter-spacing: 0.12em !important;
  text-transform: uppercase;
  color: var(--perfect-orange-hot) !important;
  background: rgba(240, 112, 0, 0.1) !important;
  border: 1px solid rgba(240, 112, 0, 0.5) !important;
}

/* Título */
${S} .eyebrow {
  font-family: 'Manrope', system-ui, sans-serif !important;
  font-weight: 800 !important;
  font-size: 0.72rem !important;
  letter-spacing: 0.14em !important;
  color: var(--perfect-orange) !important;
}
${S} .title {
  font-family: 'Bebas Neue', Impact, 'Arial Narrow', sans-serif !important;
  font-style: normal !important;
  font-weight: 400 !important;
  text-transform: uppercase;
  letter-spacing: 0.04em !important;
  line-height: 0.95 !important;
  font-size: clamp(2.1rem, 11vw, 2.8rem) !important;
  color: #f5f5f5 !important;
}
${S} .tier {
  font-family: 'Manrope', system-ui, sans-serif !important;
  font-style: normal !important;
  font-weight: 700 !important;
  font-size: 0.74rem !important;
  letter-spacing: 0.04em;
  color: #9a9aa3 !important;
}
${S} .tier.tier-beta {
  display: inline-block;
  padding: 0.12rem 0.6rem;
  border-radius: 999px;
  border: 1px solid rgba(240, 112, 0, 0.5);
  background: rgba(240, 112, 0, 0.1);
  color: var(--perfect-orange-hot) !important;
  letter-spacing: 0.1em;
  text-transform: uppercase;
}

/* Desenho do exercício: moldura de carta */
${S} .frame {
  border: 1px solid var(--perfect-line) !important;
  border-radius: 18px !important;
  background:
    linear-gradient(160deg, rgba(240, 160, 40, 0.14), transparent 55%),
    linear-gradient(180deg, #1a1a1f 0%, #101012 100%) !important;
  box-shadow: 0 14px 34px rgba(0, 0, 0, 0.45), 0 0 34px -10px rgba(240, 112, 0, 0.35) !important;
}
${S} .frame .corners { color: var(--perfect-orange) !important; }

/* Passos */
${S} .steps { gap: 0.4rem !important; }
${S} .steps li {
  display: grid;
  grid-template-columns: 28px 1fr !important;
  gap: 0.7rem !important;
  align-items: center !important;
  padding: 0.55rem 0.7rem;
  border-radius: 14px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(255, 255, 255, 0.04);
  font-family: 'Manrope', system-ui, sans-serif;
  font-size: 0.84rem !important;
  font-weight: 600;
  line-height: 1.35 !important;
  color: #f5f5f5;
}
${S} .steps .n {
  display: grid;
  place-items: center;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  background: linear-gradient(135deg, var(--perfect-orange-hot), var(--perfect-orange));
  color: #111 !important;
  font-family: 'Manrope', system-ui, sans-serif !important;
  font-size: 0.8rem !important;
  font-weight: 800;
  line-height: 1 !important;
}

/* Botões */
${S} .actions .btn-primary,
${S} .actions .btn-ghost {
  border-radius: 14px !important;
  min-height: 3rem;
  font-family: 'Manrope', system-ui, sans-serif !important;
  font-size: 0.95rem !important;
  font-weight: 800 !important;
  letter-spacing: 0.02em;
}
${S} .actions .btn-primary {
  background: linear-gradient(135deg, var(--perfect-orange-hot), var(--perfect-orange)) !important;
  color: #111 !important;
  border: 0 !important;
  box-shadow: 0 12px 30px rgba(240, 112, 0, 0.28) !important;
}
${S} .actions .btn-primary svg { color: #111; }
${S} .actions .btn-ghost {
  background: rgba(255, 255, 255, 0.05) !important;
  border: 1px solid rgba(255, 255, 255, 0.14) !important;
  color: #f5f5f5 !important;
  box-shadow: none !important;
}

/* Notas */
${S} .privacy,
${S} .film-placement-note {
  font-family: 'Manrope', system-ui, sans-serif !important;
  font-size: 0.72rem !important;
  color: #9a9aa3 !important;
}
`
