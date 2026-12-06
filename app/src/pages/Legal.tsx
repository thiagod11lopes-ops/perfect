import { Link } from 'react-router-dom'
import { brand } from '../data/content'
import {
  DRAFT_NOTICE,
  LEGAL_CONFIG,
  PRIVACY_SECTIONS,
  TERMS_SECTIONS,
  type LegalSection,
} from '../data/legal'
import { useAppBase } from '../hooks/useAppBase'

function LegalPage({
  eyebrow,
  title,
  sections,
}: {
  eyebrow: string
  title: string
  sections: LegalSection[]
}) {
  const { path } = useAppBase()
  return (
    <div className="app-shell">
      <main className="main fade-in" style={{ maxWidth: 720 }}>
        <div className="stack">
          <header className="stack-sm">
            <p className="eyebrow">{eyebrow}</p>
            <h1 className="display h1">{title}</h1>
            <p className="muted">
              {brand.name} · versão {LEGAL_CONFIG.version} · atualizado em {LEGAL_CONFIG.updatedAt}
            </p>
            <p className="form-error" role="note">{DRAFT_NOTICE}</p>
          </header>
          {sections.map((s) => (
            <section key={s.title} className="card stack-sm">
              <strong>{s.title}</strong>
              {s.paragraphs.map((p) => (
                <p key={p} className="muted" style={{ margin: 0 }}>{p}</p>
              ))}
            </section>
          ))}
          <Link to={path('/')} className="btn btn-ghost btn-sm" style={{ width: 'fit-content' }}>
            Voltar ao app
          </Link>
        </div>
      </main>
    </div>
  )
}

export function Terms() {
  return <LegalPage eyebrow="Documento legal" title="Termos de Uso" sections={TERMS_SECTIONS} />
}

export function Privacy() {
  return <LegalPage eyebrow="Documento legal" title="Política de Privacidade" sections={PRIVACY_SECTIONS} />
}
