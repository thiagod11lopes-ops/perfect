type WaterNavCupProps = {
  percent: number
  size?: 'sm' | 'lg'
}

/** Copo da aba Hidratação — preenchimento = % da meta diária. */
export function WaterNavCup({ percent, size = 'sm' }: WaterNavCupProps) {
  const pct = Math.max(0, Math.min(100, Math.round(percent)))
  return (
    <span
      className={`nav-water-cup${size === 'lg' ? ' nav-water-cup--lg' : ''}`}
      style={{ ['--water-pct' as string]: String(pct) }}
      aria-hidden
    >
      <span className="nav-water-cup__glass">
        <span className="nav-water-cup__fill" />
      </span>
      <span className="nav-water-cup__pct">{pct}%</span>
    </span>
  )
}
