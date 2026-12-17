export type NavIconName = 'treino' | 'dieta' | 'mapa'

const PATHS: Record<NavIconName, React.ReactNode> = {
  treino: (
    <>
      <path d="M6.5 6.5v11M17.5 6.5v11M3.5 9.5v5M20.5 9.5v5M6.5 12h11" />
    </>
  ),
  dieta: (
    <>
      <path d="M6 3v5.5a3 3 0 0 0 6 0V3M9 3v18" />
      <path d="M18 21V3c-2.4 1.7-3.4 4.4-3.4 7.2V13H18" />
    </>
  ),
  mapa: (
    <>
      <path d="M12 21.5s6.5-5.4 6.5-10.5a6.5 6.5 0 1 0-13 0c0 5.1 6.5 10.5 6.5 10.5z" />
      <circle cx="12" cy="11" r="2.3" />
    </>
  ),
}

/** Ícone de linha das abas (herda a cor do texto da aba). */
export function NavIcon({ name, day }: { name: NavIconName; day?: number }) {
  return (
    <span className="nav-ico nav-ico-svg" aria-hidden>
      <svg
        viewBox="0 0 24 24"
        width="24"
        height="24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {PATHS[name]}
      </svg>
      {day != null ? <b className="nav-ico-badge">{day}</b> : null}
    </span>
  )
}
