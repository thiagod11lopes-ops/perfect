import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { brand, goldenRules } from '../data/content'
import { nicknameFormatError } from '../data/nickname'
import { publicUrl } from '../utils/publicUrl'
import {
  checkNicknameAvailability,
  claimNicknameRemote,
  fetchMyNicknameRemote,
} from '../utils/leaderboardApi'
import {
  cloneDailyRoutine,
  completedWeekdayCount,
  exampleRoutine,
  exampleWeeklyRoutine,
  intervalFields,
  isOptionalAgendaSlot,
  isRoutineComplete,
  isWeeklyRoutineComplete,
  setOptionalNotApplicable,
  pointFields,
  WEEKDAY_META,
  WEEKDAY_ORDER,
  type RoutineIntervalSlot,
  syncSleepEndWithWake,
  type RoutinePointSlot,
  type WeekdayIndex,
  type WeeklyRoutine,
} from '../data/routine'
import { OptionalAgendaBlock } from '../components/OptionalAgendaBlock'
import { ageFromBirthDate, validateProfile, type ProfileField } from '../data/profileValidation'
import type { ProgressPoseId } from '../data/progressCycle'
import { defaultStartDateKey } from '../data/startDate'
import { AccountAvatarMenu } from '../components/AccountAvatarMenu'
import { GoalKgPicker } from '../components/GoalKgPicker'
import { ProgressPhotosEditor } from '../components/ProgressPhotosEditor'
import { StartDatePicker } from '../components/StartDatePicker'
import type { Profile } from '../data/types'
import { useAppBase } from '../hooks/useAppBase'
import {
  SCREENING_BLOCKED_MESSAGE,
  SCREENING_CLEARANCE_MESSAGE,
  SCREENING_QUESTIONS,
  screeningOutcome,
  screeningQuestionsFor,
} from '../data/healthScreening'
import { AI_CONSENT_TEXT, LEGAL_CONFIG } from '../data/legal'
import { useApp } from '../store/AppContext'
import { useDevToolsAllowed } from '../hooks/useIsAdmin'
import { scrollPhoneContentToTop } from '../utils/scrollPhoneToTop'

const blank: Profile = {
  name: '',
  nickname: '',
  birthDate: '',
  age: '',
  sex: '',
  weight: '',
  height: '',
  goalKg: '',
  health: '',
  meds: '',
  allergies: '',
}

const exampleProfile: Profile = {
  name: 'Cristiano Santos',
  nickname: 'CrisTopo',
  birthDate: '1985-05-14',
  age: '40',
  sex: 'M',
  weight: '78',
  height: '175',
  goalKg: '',
  health: 'Nenhum',
  meds: 'Não',
  allergies: 'Nenhuma',
  screening: Object.fromEntries(SCREENING_QUESTIONS.map((q) => [q.id, 'nao' as const])),
}

const stepLabels = ['Visão geral', 'Inscrição', 'Fotos', 'Regras', 'Rotina']
/** Rascunho da inscrição (sem fotos — data URLs estouram a cota). */
const ONBOARD_DRAFT_KEY = 'perfect-onboard-draft'
const LEGACY_ONBOARD_STEP_KEY = 'perfect-onboard-step'

type OnboardDraft = {
  step: number
  profile: Profile
  weekly: WeeklyRoutine
  accepted: boolean
  acceptedLegal: boolean
  acceptedAi: boolean
  startChoice: string | null
  activeDay: WeekdayIndex
}

function readOnboardDraft(): OnboardDraft | null {
  try {
    sessionStorage.removeItem(LEGACY_ONBOARD_STEP_KEY)
  } catch {
    /* ignore */
  }
  try {
    const raw = sessionStorage.getItem(ONBOARD_DRAFT_KEY)
    if (!raw) return null
    const data = JSON.parse(raw) as Partial<OnboardDraft>
    if (!data || typeof data !== 'object') return null
    const step = typeof data.step === 'number' && data.step >= 0 && data.step <= 4 ? data.step : 0
    const profile = data.profile && typeof data.profile === 'object' ? { ...blank, ...data.profile } : blank
    const weekly =
      data.weekly && typeof data.weekly === 'object' ? (data.weekly as WeeklyRoutine) : exampleWeeklyRoutine()
    const activeDay =
      typeof data.activeDay === 'number' && data.activeDay >= 0 && data.activeDay <= 6
        ? (data.activeDay as WeekdayIndex)
        : 1
    return {
      step,
      profile,
      weekly,
      accepted: Boolean(data.accepted),
      acceptedLegal: Boolean(data.acceptedLegal),
      acceptedAi: Boolean(data.acceptedAi),
      startChoice: typeof data.startChoice === 'string' ? data.startChoice : null,
      activeDay,
    }
  } catch {
    return null
  }
}

function clearOnboardDraft() {
  try {
    sessionStorage.removeItem(ONBOARD_DRAFT_KEY)
    sessionStorage.removeItem(LEGACY_ONBOARD_STEP_KEY)
  } catch {
    /* ignore */
  }
}

export function Onboarding() {
  const { state, dispatch } = useApp()
  const onboardingTest = state.onboardingTest
  const navigate = useNavigate()
  const { path, isMobileSim } = useAppBase()
  const canFillExample = useDevToolsAllowed()
  const [draft] = useState(readOnboardDraft)
  const [step, setStep] = useState(() => draft?.step ?? 0)
  const [profile, setProfile] = useState<Profile>(() => draft?.profile ?? blank)
  // Parte de horários sugeridos (rotina comum): a pessoa só ajusta o que for diferente.
  const [weekly, setWeekly] = useState<WeeklyRoutine>(() => draft?.weekly ?? exampleWeeklyRoutine())
  const [showProfileErrors, setShowProfileErrors] = useState(false)
  // Início do desafio: sempre a partir de amanhã (hoje é o dia de cadastro e configuração).
  const [startChoice, setStartChoice] = useState<string | null>(() => draft?.startChoice ?? null)
  const startDate = startChoice ?? defaultStartDateKey()
  const [activeDay, setActiveDay] = useState<WeekdayIndex>(() => draft?.activeDay ?? 1)
  const [copyFlash, setCopyFlash] = useState('')
  const [accepted, setAccepted] = useState(() => draft?.accepted ?? false)
  const [acceptedLegal, setAcceptedLegal] = useState(() => draft?.acceptedLegal ?? false)
  const [acceptedAi, setAcceptedAi] = useState(() => draft?.acceptedAi ?? false)
  const [nickStatus, setNickStatus] = useState<'idle' | 'checking' | 'ok' | 'taken' | 'error'>('idle')
  const [nickRemoteError, setNickRemoteError] = useState('')
  const [nickLocked, setNickLocked] = useState(false)
  const [claimBusy, setClaimBusy] = useState(false)
  const [initialPhotos, setInitialPhotos] = useState<Partial<Record<ProgressPoseId, string>>>({})
  const finishingRef = useRef(false)

  const lockExistingNickname = (nickname: string) => {
    const nick = nickname.trim()
    if (!nick) return
    setProfile((p) => ({ ...p, nickname: nick }))
    setNickLocked(true)
    setNickStatus('ok')
    setNickRemoteError('')
  }

  useEffect(() => {
    if (finishingRef.current) return
    try {
      const payload: OnboardDraft = {
        step,
        profile,
        weekly,
        accepted,
        acceptedLegal,
        acceptedAi,
        startChoice,
        activeDay,
      }
      sessionStorage.setItem(ONBOARD_DRAFT_KEY, JSON.stringify(payload))
    } catch {
      /* ignore quota / private mode */
    }
  }, [step, profile, weekly, accepted, acceptedLegal, acceptedAi, startChoice, activeDay])

  useLayoutEffect(() => {
    if (step !== 3 && step !== 4) return
    scrollPhoneContentToTop()
    requestAnimationFrame(scrollPhoneContentToTop)
  }, [step])

  const [phoneAppEl, setPhoneAppEl] = useState<HTMLElement | null>(null)

  useLayoutEffect(() => {
    const phone = document.querySelector<HTMLElement>('.phone-app')
    if (!phone) return
    const pinOn = isMobileSim && step === 4
    phone.classList.toggle('has-routine-day-pin', pinOn)
    setPhoneAppEl(pinOn ? phone : null)
    return () => {
      phone.classList.remove('has-routine-day-pin')
    }
  }, [isMobileSim, step])

  const dayRoutine = weekly[activeDay]
  const doneDays = completedWeekdayCount(weekly)
  const profileErrors = validateProfile(profile)
  const outcome = screeningOutcome(profile.screening, profile.sex)
  const screeningProblem =
    outcome === 'incomplete'
      ? 'Responda todas as perguntas de saúde.'
      : outcome === 'blocked'
        ? SCREENING_BLOCKED_MESSAGE
        : outcome === 'clearance' && !profile.medicalClearance
          ? 'Confirme que você tem liberação médica para continuar.'
          : null
  const profileValid = Object.keys(profileErrors).length === 0 && screeningProblem == null
  const profileAge = profile.birthDate ? ageFromBirthDate(profile.birthDate) : null
  /** Erro de campo: obrigatórios só após tentar continuar; os já digitados, na hora. */
  const fieldError = (field: ProfileField): string | undefined => {
    const value = field === 'name' ? '' : profile[field]
    return showProfileErrors || value !== '' ? profileErrors[field] : undefined
  }

  const update = (key: keyof Profile, value: string) => {
    if (key === 'birthDate') {
      const age = value ? ageFromBirthDate(value) : null
      setProfile((p) => ({ ...p, birthDate: value, age: age == null ? '' : String(age) }))
      return
    }
    if (key === 'sex') {
      // Masculino não responde à pergunta de gravidez: qualquer resposta anterior volta para "Não".
      setProfile((p) => ({
        ...p,
        sex: value as Profile['sex'],
        screening: value === 'M' ? { ...(p.screening ?? {}), pregnant: 'nao' } : p.screening,
      }))
      return
    }
    setProfile((p) => ({ ...p, [key]: value }))
    if (key === 'weight') {
      dispatch({ type: 'PATCH_PROFILE', patch: { weight: value } })
    }
  }

  const answerScreening = (id: string, value: 'sim' | 'nao') => {
    setProfile((p) => ({ ...p, screening: { ...(p.screening ?? {}), [id]: value } }))
  }

  const updatePoint = (key: RoutinePointSlot, value: string) => {
    setWeekly((w) => ({
      ...w,
      // O fim do sono acompanha o horário de acordar.
      [activeDay]: syncSleepEndWithWake({ ...w[activeDay], [key]: value }),
    }))
  }

  const updateInterval = (key: RoutineIntervalSlot, edge: 'start' | 'end', value: string) => {
    setWeekly((w) => ({
      ...w,
      [activeDay]: {
        ...w[activeDay],
        [key]: { ...w[activeDay][key], [edge]: value },
      },
    }))
  }

  const flashCopy = (message: string) => {
    setCopyFlash(message)
    window.setTimeout(() => setCopyFlash(''), 2200)
  }

  const copyRoutineFromPreviousDay = () => {
    const idx = WEEKDAY_ORDER.indexOf(activeDay)
    if (idx <= 0) return
    const previousDay = WEEKDAY_ORDER[idx - 1]!
    setWeekly((w) => ({
      ...w,
      [activeDay]: cloneDailyRoutine(w[previousDay]),
    }))
    flashCopy(`Rotina copiada de ${WEEKDAY_META[previousDay].short}`)
  }

  // Conta que já reservou apelido: trava o campo e segue o cadastro com esse valor.
  // No teste de onboarding o apelido fica livre e não é gravado na conta.
  useEffect(() => {
    if (onboardingTest) return
    let alive = true
    void fetchMyNicknameRemote().then((r) => {
      if (!alive || !r.nickname) return
      lockExistingNickname(r.nickname)
    })
    return () => {
      alive = false
    }
  }, [onboardingTest])

  useEffect(() => {
    if (nickLocked) {
      setNickStatus('ok')
      setNickRemoteError('')
      return
    }
    const raw = profile.nickname
    const format = nicknameFormatError(raw)
    if (format) {
      setNickStatus('idle')
      setNickRemoteError('')
      return
    }
    if (onboardingTest) {
      setNickStatus('ok')
      setNickRemoteError('')
      return
    }
    setNickStatus('checking')
    setNickRemoteError('')
    const t = window.setTimeout(() => {
      void checkNicknameAvailability(raw).then((r) => {
        if (nicknameFormatError(profile.nickname)) return
        if (!r.ok && r.error) {
          setNickStatus('error')
          setNickRemoteError(r.error)
          return
        }
        if (r.available) {
          setNickStatus('ok')
          setNickRemoteError('')
          if (r.yours) lockExistingNickname(raw)
        } else {
          setNickStatus('taken')
          setNickRemoteError(r.error || 'Este apelido já está em uso.')
        }
      })
    }, 450)
    return () => window.clearTimeout(t)
  }, [profile.nickname, nickLocked, onboardingTest])

  const start = async () => {
    if (!profileValid) {
      setShowProfileErrors(true)
      setStep(1)
      return
    }
    if (!nickLocked && nickStatus === 'taken') {
      setShowProfileErrors(true)
      setStep(1)
      return
    }
    if (!isWeeklyRoutineComplete(weekly)) return

    if (onboardingTest) {
      const format = nicknameFormatError(profile.nickname.trim())
      if (format) {
        setShowProfileErrors(true)
        setNickStatus('error')
        setNickRemoteError(format)
        setStep(1)
        return
      }
      finishingRef.current = true
      clearOnboardDraft()
      dispatch({
        type: 'COMPLETE_ONBOARDING',
        profile: { ...profile, nickname: profile.nickname.trim() },
        routine: weekly,
        startDate,
        consents: { version: LEGAL_CONFIG.version, acceptedAt: new Date().toISOString(), aiPhotos: acceptedAi },
        initialProgressPhotos: initialPhotos,
      })
      navigate(path('/'))
      return
    }

    setClaimBusy(true)
    let nickToClaim = profile.nickname.trim()

    // Remount / retorno da câmera zera nickStatus; revalida em vez de empurrar de volta ao cadastro.
    if (!nickLocked && nickStatus !== 'ok') {
      const format = nicknameFormatError(nickToClaim)
      if (format) {
        setClaimBusy(false)
        setShowProfileErrors(true)
        setStep(1)
        return
      }
      const avail = await checkNicknameAvailability(nickToClaim)
      if (!avail.ok && avail.error) {
        setClaimBusy(false)
        setShowProfileErrors(true)
        setNickStatus('error')
        setNickRemoteError(avail.error)
        setStep(1)
        return
      }
      if (!avail.available) {
        setClaimBusy(false)
        setShowProfileErrors(true)
        setNickStatus('taken')
        setNickRemoteError(avail.error || 'Este apelido já está em uso.')
        setStep(1)
        return
      }
      if (avail.yours) {
        lockExistingNickname(nickToClaim)
      } else {
        setNickStatus('ok')
      }
    }

    let claimed = await claimNicknameRemote(nickToClaim)
    if (!claimed.ok) {
      const existing =
        claimed.existingNickname?.trim() ||
        (claimed.error?.includes('não pode ser trocado')
          ? (await fetchMyNicknameRemote()).nickname?.trim()
          : undefined)
      if (existing) {
        lockExistingNickname(existing)
        nickToClaim = existing
        claimed = await claimNicknameRemote(nickToClaim)
      }
    }
    setClaimBusy(false)
    if (!claimed.ok) {
      setShowProfileErrors(true)
      setStep(1)
      setNickStatus('taken')
      setNickRemoteError(claimed.error || 'Não foi possível reservar o apelido.')
      return
    }
    finishingRef.current = true
    clearOnboardDraft()
    dispatch({
      type: 'COMPLETE_ONBOARDING',
      profile: { ...profile, nickname: claimed.nickname || nickToClaim },
      routine: weekly,
      startDate,
      consents: { version: LEGAL_CONFIG.version, acceptedAt: new Date().toISOString(), aiPhotos: acceptedAi },
      initialProgressPhotos: initialPhotos,
    })
    navigate(path('/'))
  }

  const mealFields = pointFields.filter((f) => f.section === 'refeicoes')
  const activityIntervals = intervalFields.filter((f) => f.section === 'atividade')
  const agendaIntervals = intervalFields.filter((f) => f.section === 'agenda')
  const activeMeta = WEEKDAY_META[activeDay]

  return (
    <div className="app-shell">
      <main className="main fade-in" style={isMobileSim ? undefined : { maxWidth: 720 }}>
        <div className="hero-panel stack">
          <div className="page-eyebrow-row onboarding-hero-account">
            <p className="eyebrow">Bem-vindo ao desafio</p>
            <AccountAvatarMenu />
          </div>
          <div className="onboarding-hero-brand">
            <img className="logo-mark" src={publicUrl('/logo.jpg?v=perfect-circle-20261209')} alt={brand.name} />
            <h1 className="display h1">O SEU MELHOR</h1>
            <div className="onboarding-hero-chips">
              <span className="stat-chip orange">28 dias</span>
              <span className="stat-chip">4 fases</span>
              <span className="stat-chip">Dieta + Treino + Missões</span>
            </div>
          </div>
        </div>

        <div className="stack" style={{ marginTop: '1.1rem' }}>
          <div className="pill-tabs" role="tablist" aria-label="Etapas da inscrição">
            {stepLabels.map((label, i) => (
              <button
                key={label}
                type="button"
                className={step === i ? 'active' : ''}
                disabled={i > step}
                onClick={() => i <= step && setStep(i)}
              >
                {label}
              </button>
            ))}
          </div>

          {step === 0 && (
            <div className="card stack">
              <h2 className="display h2">Sua jornada</h2>
              <p className="muted">
                Leia a visão geral, faça a inscrição, aceite as regras e informe sua rotina. Fotos
                iniciais são opcionais. As cartas do dia liberam nos horários que você definir.
              </p>
              <div className="card soft stack-sm">
                <p className="eyebrow">Como funciona</p>
                <p style={{ margin: 0 }}>1. Inscrição + rotina por dia da semana</p>
                <p style={{ margin: 0 }}>2. Cartas liberam nos seus horários</p>
                <p style={{ margin: 0 }}>3. Verificação e moedinhas</p>
              </div>
              <button className="btn btn-primary btn-block" type="button" onClick={() => setStep(1)}>
                Começar inscrição
              </button>
            </div>
          )}

          {step === 1 && (
            <div className="card stack form-card">
              <div className="form-header">
                <div>
                  <h2 className="display h2">Formulário de inscrição</h2>
                  <p className="muted form-hint">Dados de saúde são sensíveis: usamos só para a sua segurança no desafio (veja a Política de Privacidade).</p>
                </div>
                {canFillExample ? (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm form-example-btn"
                    onClick={() => {
                      const nick = nickLocked
                        ? profile.nickname
                        : `Admin${Date.now().toString(36).slice(-6)}`
                      setProfile({ ...exampleProfile, nickname: nick })
                      setWeekly(exampleWeeklyRoutine())
                      setAccepted(true)
                      setAcceptedLegal(true)
                      setAcceptedAi(true)
                      setShowProfileErrors(false)
                      if (nickLocked) {
                        setNickStatus('ok')
                        setNickRemoteError('')
                      } else {
                        setNickStatus('idle')
                        setNickRemoteError('')
                      }
                    }}
                  >
                    Preencher exemplo
                  </button>
                ) : null}
              </div>

              <div className="form-section">
                <p className="form-section-title">Identificação</p>
                <div className={`field${fieldError('name') ? ' has-error' : ''}`}>
                  <label htmlFor="profile-name">Nome completo</label>
                  <input id="profile-name" value={profile.name} onChange={(e) => update('name', e.target.value)} placeholder="Seu nome" autoComplete="name" />
                  {fieldError('name') ? <p className="field-error" role="alert">{fieldError('name')}</p> : null}
                </div>
                <div
                  className={`field${
                    fieldError('nickname') || nickStatus === 'taken' || (showProfileErrors && nickRemoteError)
                      ? ' has-error'
                      : ''
                  }`}
                >
                  <label htmlFor="profile-nickname">Apelido no ranking</label>
                  <input
                    id="profile-nickname"
                    value={profile.nickname}
                    onChange={(e) => {
                      if (!nickLocked) update('nickname', e.target.value)
                    }}
                    placeholder="Ex.: TopoFit"
                    autoComplete="off"
                    maxLength={16}
                    spellCheck={false}
                    readOnly={nickLocked}
                    aria-readonly={nickLocked || undefined}
                  />
                  <p className="muted" style={{ margin: '0.3rem 0 0', fontSize: '0.8rem' }}>
                    {nickLocked
                      ? 'Este apelido já está ligado à sua conta e não pode ser trocado.'
                      : 'Público no placar. Único no app · 3–16 caracteres · sem espaços.'}
                  </p>
                  {fieldError('nickname') ? (
                    <p className="field-error" role="alert">{fieldError('nickname')}</p>
                  ) : nickLocked ? (
                    <p className="muted" style={{ margin: '0.3rem 0 0', fontSize: '0.8rem', color: 'var(--ok, #3ecf8e)' }}>
                      Apelido reservado na sua conta.
                    </p>
                  ) : nickStatus === 'checking' ? (
                    <p className="muted" style={{ margin: '0.3rem 0 0', fontSize: '0.8rem' }}>
                      Verificando disponibilidade…
                    </p>
                  ) : nickStatus === 'ok' ? (
                    <p className="muted" style={{ margin: '0.3rem 0 0', fontSize: '0.8rem', color: 'var(--ok, #3ecf8e)' }}>
                      Apelido disponível.
                    </p>
                  ) : nickRemoteError ? (
                    <p className="field-error" role="alert">{nickRemoteError}</p>
                  ) : null}
                </div>
                <div className={`field${fieldError('birthDate') ? ' has-error' : ''}`}>
                  <label htmlFor="profile-birth">Nascimento (18 anos ou mais)</label>
                  <input id="profile-birth" type="date" value={profile.birthDate} onChange={(e) => update('birthDate', e.target.value)} />
                  {fieldError('birthDate') ? (
                    <p className="field-error" role="alert">{fieldError('birthDate')}</p>
                  ) : profileAge != null ? (
                    <p className="muted" style={{ margin: '0.3rem 0 0', fontSize: '0.8rem' }}>Idade: {profileAge} anos</p>
                  ) : null}
                </div>
                <div className={`field${fieldError('sex') ? ' has-error' : ''}`}>
                  <label htmlFor="profile-sex">Sexo</label>
                  <select id="profile-sex" value={profile.sex} onChange={(e) => update('sex', e.target.value)}>
                    <option value="">Selecione</option>
                    <option value="F">Feminino</option>
                    <option value="M">Masculino</option>
                    <option value="Outro">Outro</option>
                  </select>
                  {fieldError('sex') ? <p className="field-error" role="alert">{fieldError('sex')}</p> : null}
                </div>
              </div>

              <div className="form-section">
                <p className="form-section-title">Medidas</p>
                <div className="form-row">
                  <div className={`field${fieldError('weight') ? ' has-error' : ''}`}>
                    <label htmlFor="profile-weight">Peso (kg)</label>
                    <input id="profile-weight" value={profile.weight} onChange={(e) => update('weight', e.target.value)} inputMode="decimal" placeholder="78" />
                    {fieldError('weight') ? <p className="field-error" role="alert">{fieldError('weight')}</p> : null}
                  </div>
                  <div className={`field${fieldError('height') ? ' has-error' : ''}`}>
                    <label htmlFor="profile-height">Altura (cm)</label>
                    <input id="profile-height" value={profile.height} onChange={(e) => update('height', e.target.value)} inputMode="numeric" placeholder="175" />
                    {fieldError('height') ? <p className="field-error" role="alert">{fieldError('height')}</p> : null}
                  </div>
                </div>
                <GoalKgPicker
                  value={profile.goalKg}
                  weightKg={profile.weight}
                  error={fieldError('goalKg')}
                  onChange={(next) => update('goalKg', next)}
                />
              </div>

              <div className="form-section">
                <p className="form-section-title">Saúde</p>
                <div className="stack-sm" data-screening-block>
                  {screeningQuestionsFor(profile.sex).map((q) => (
                    <fieldset key={q.id} className="screening-q">
                      <legend>{q.text}</legend>
                      <label>
                        <input type="radio" name={`screening-${q.id}`} value="nao" checked={profile.screening?.[q.id] === 'nao'} onChange={() => answerScreening(q.id, 'nao')} />
                        Não
                      </label>
                      <label>
                        <input type="radio" name={`screening-${q.id}`} value="sim" checked={profile.screening?.[q.id] === 'sim'} onChange={() => answerScreening(q.id, 'sim')} />
                        Sim
                      </label>
                    </fieldset>
                  ))}
                  {outcome === 'blocked' ? (
                    <p className="form-error" role="alert" data-screening-result="blocked">{SCREENING_BLOCKED_MESSAGE}</p>
                  ) : null}
                  {outcome === 'clearance' ? (
                    <div className="card soft stack-sm" data-screening-result="clearance">
                      <p style={{ margin: 0 }}>{SCREENING_CLEARANCE_MESSAGE}</p>
                      <label className="row" style={{ alignItems: 'flex-start' }}>
                        <input type="checkbox" id="medical-clearance" checked={profile.medicalClearance === true} onChange={(e) => setProfile((p) => ({ ...p, medicalClearance: e.target.checked }))} />
                        <span>Tenho liberação médica para dieta e exercícios.</span>
                      </label>
                    </div>
                  ) : null}
                  {showProfileErrors && screeningProblem && outcome !== 'blocked' ? (
                    <p className="field-error" role="alert">{screeningProblem}</p>
                  ) : null}
                </div>
                <div className="field">
                  <label>Detalhes de problemas de saúde (opcional)</label>
                  <textarea rows={2} value={profile.health} onChange={(e) => update('health', e.target.value)} placeholder="Nenhum" />
                </div>
                <div className="field">
                  <label>Medicamentos de uso contínuo (opcional)</label>
                  <textarea rows={2} value={profile.meds} onChange={(e) => update('meds', e.target.value)} placeholder="Não" />
                </div>
                <div className="field">
                  <label>Alergia alimentar (opcional)</label>
                  <textarea rows={2} value={profile.allergies} onChange={(e) => update('allergies', e.target.value)} placeholder="Nenhuma" />
                </div>
              </div>

              <div className="stack-sm">
                <div className="row" style={{ gap: '0.55rem', flexWrap: 'wrap' }}>
                  <button className="btn btn-ghost" type="button" onClick={() => setStep(0)}>
                    Voltar
                  </button>
                  <button
                    className="btn btn-primary"
                    type="button"
                    onClick={() => {
                      if (!profileValid || nickStatus !== 'ok') {
                        setShowProfileErrors(true)
                        return
                      }
                      setStep(3)
                      scrollPhoneContentToTop()
                    }}
                    style={{ flex: 1 }}
                  >
                    Continuar para as regras
                  </button>
                </div>
                <button
                  className="btn btn-ghost btn-block"
                  type="button"
                  onClick={() => {
                    if (!profileValid || nickStatus !== 'ok') {
                      setShowProfileErrors(true)
                      return
                    }
                    setStep(2)
                    scrollPhoneContentToTop()
                  }}
                >
                  Adicionar fotos iniciais (opcional)
                </button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="card stack">
              <h2 className="display h2">Fotos iniciais</h2>
              <p className="muted">
                Opcional: registre as 4 poses agora para comparar no fim dos 28 dias. Você também pode
                fazer isso depois em Progresso e fotos. As imagens ficam só neste aparelho.
              </p>
              <ProgressPhotosEditor photos={initialPhotos} onChange={setInitialPhotos} />
              <div className="row" style={{ gap: '0.55rem', flexWrap: 'wrap' }}>
                <button className="btn btn-ghost" type="button" onClick={() => setStep(1)}>
                  Voltar
                </button>
                <button
                  className="btn btn-primary"
                  type="button"
                  onClick={() => {
                    setStep(3)
                    scrollPhoneContentToTop()
                  }}
                  style={{ flex: 1 }}
                >
                  Continuar para as regras
                </button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="card stack">
              <h2 className="display h2">10 regras de ouro</h2>
              <p className="muted">Aceite as regras e avance para montar sua rotina diária.</p>
              <div className="stack-sm">
                {goldenRules.map((rule, i) => (
                  <div key={rule.title} className="card soft">
                    <p className="eyebrow">{String(i + 1).padStart(2, '0')}</p>
                    <strong>{rule.title}</strong>
                    <p className="muted" style={{ marginBottom: 0 }}>{rule.text}</p>
                  </div>
                ))}
              </div>
              <label className="row" style={{ alignItems: 'flex-start' }}>
                <input type="checkbox" id="accept-rules" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} />
                <span className="muted">
                  Li e aceito as orientações do desafio. Entendo que o cardápio é coletivo e não substitui
                  atendimento individual.
                </span>
              </label>
              <label className="row" style={{ alignItems: 'flex-start' }}>
                <input type="checkbox" id="accept-legal" checked={acceptedLegal} onChange={(e) => setAcceptedLegal(e.target.checked)} />
                <span className="muted">
                  Li e aceito os{' '}
                  <a href={path('/termos')} target="_blank" rel="noopener noreferrer">Termos de Uso</a> e a{' '}
                  <a href={path('/privacidade')} target="_blank" rel="noopener noreferrer">Política de Privacidade</a>,
                  inclusive o tratamento dos meus dados de saúde para a minha segurança no desafio.
                </span>
              </label>
              <label className="row" style={{ alignItems: 'flex-start' }}>
                <input type="checkbox" id="accept-ai" checked={acceptedAi} onChange={(e) => setAcceptedAi(e.target.checked)} />
                <span className="muted">{AI_CONSENT_TEXT}</span>
              </label>
              <div className="row" style={{ gap: '0.55rem', flexWrap: 'wrap' }}>
                <button className="btn btn-ghost" type="button" onClick={() => setStep(1)}>
                  Voltar
                </button>
                <button
                  className="btn btn-primary"
                  type="button"
                  disabled={!accepted || !acceptedLegal || !acceptedAi}
                  onClick={() => {
                    setStep(4)
                    scrollPhoneContentToTop()
                  }}
                  style={{ flex: 1 }}
                >
                  Continuar para a rotina
                </button>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="card stack form-card">
              <div className="form-header">
                <div>
                  <h2 className="display h2">Sua rotina diária</h2>
                  <p className="muted form-hint">
                    Já preenchemos horários sugeridos para todos os dias. Ajuste só o que for diferente
                    da sua rotina — as cartas liberam nesses horários.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm form-example-btn"
                  onClick={() => {
                    setWeekly(exampleWeeklyRoutine())
                    setActiveDay(1)
                    flashCopy('Horários sugeridos restaurados em todos os dias')
                  }}
                >
                  Restaurar sugestão
                </button>
              </div>

              <p className="routine-suggestion-note">
                Confira principalmente <strong>refeições</strong> e <strong>treino</strong>. Dias de
                descanso e fim de semana podem ter horários diferentes — use as abas acima.
              </p>

              <div className="routine-week-progress" aria-live="polite">
                <strong>{doneDays}/7 dias prontos</strong>
                <span className="muted">
                  {doneDays === 7 ? 'Rotina completa' : 'Faltam horários em alguns dias'}
                </span>
              </div>

              <div className="routine-day-tabs" role="tablist" aria-label="Dias da semana">
                {WEEKDAY_ORDER.map((day) => {
                  const complete = isRoutineComplete(weekly[day])
                  const meta = WEEKDAY_META[day]
                  return (
                    <button
                      key={day}
                      type="button"
                      role="tab"
                      aria-selected={activeDay === day}
                      className={`routine-day-tab${activeDay === day ? ' is-active' : ''}${complete ? ' is-complete' : ''}`}
                      onClick={() => setActiveDay(day)}
                    >
                      <span>{meta.short}</span>
                      {complete ? <span className="routine-day-check" aria-hidden>✓</span> : null}
                    </button>
                  )
                })}
              </div>

              {!isMobileSim ? (
                <div className="routine-day-sticky" key={activeDay} aria-live="polite">
                  <p className="routine-day-sticky-eyebrow">Editando rotina</p>
                  <p className="routine-day-sticky-title">{activeMeta.long}</p>
                </div>
              ) : null}

              <button
                type="button"
                className="routine-copy-prev-btn"
                onClick={copyRoutineFromPreviousDay}
                disabled={WEEKDAY_ORDER.indexOf(activeDay) === 0}
              >
                Copiar rotina do dia anterior
              </button>
              {copyFlash ? (
                <p className="routine-copy-flash" role="status">
                  {copyFlash}
                </p>
              ) : null}

              <div className="routine-day-panel" role="tabpanel" aria-label={activeMeta.long}>
                <div className="routine-day-heading">
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() =>
                      setWeekly((w) => ({
                        ...w,
                        [activeDay]: cloneDailyRoutine(exampleRoutine),
                      }))
                    }
                  >
                    Restaurar sugestão neste dia
                  </button>
                </div>

                <div className="form-section">
                  <p className="form-section-title">Refeições</p>
                  <div className="form-row routine-grid">
                    {mealFields.map((f) => (
                      <div className="field" key={f.key}>
                        <label htmlFor={`routine-${activeDay}-${f.key}`}>{f.label}</label>
                        <input
                          id={`routine-${activeDay}-${f.key}`}
                          type="time"
                          value={dayRoutine[f.key]}
                          onChange={(e) => updatePoint(f.key, e.target.value)}
                          required
                        />
                      </div>
                    ))}
                  </div>
                </div>

                <div className="form-section">
                  <p className="form-section-title">Treino e sono</p>
                  {activityIntervals.map((f) => (
                    <div className="routine-interval" key={f.key}>
                      <p className="routine-interval-label">{f.label}</p>
                      <div className="form-row">
                        <div className="field">
                          <label htmlFor={`routine-${activeDay}-${f.key}-start`}>Início</label>
                          <input
                            id={`routine-${activeDay}-${f.key}-start`}
                            type="time"
                            value={dayRoutine[f.key].start}
                            onChange={(e) => updateInterval(f.key, 'start', e.target.value)}
                            required
                          />
                        </div>
                        <div className="field">
                          <label htmlFor={`routine-${activeDay}-${f.key}-end`}>
                            Fim{f.key === 'sleep' ? ' (acompanha o Acorda)' : ''}
                          </label>
                          <input
                            id={`routine-${activeDay}-${f.key}-end`}
                            type="time"
                            value={dayRoutine[f.key].end}
                            readOnly={f.key === 'sleep'}
                            onChange={(e) => {
                              if (f.key !== 'sleep') updateInterval(f.key, 'end', e.target.value)
                            }}
                            required
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="form-section">
                  <p className="form-section-title">Opcionais: trabalho, descanso, lazer e estudo</p>
                  <p className="form-hint">
                    Pode deixar em branco. Se preencher, informe início e fim. Sem o horário de
                    descanso, a água do descanso abre às 06:00.
                  </p>
                  {agendaIntervals.map((f) => {
                    if (!isOptionalAgendaSlot(f.key)) return null
                    const slot = f.key
                    return (
                      <OptionalAgendaBlock
                        key={slot}
                        idPrefix={`routine-${activeDay}`}
                        slot={slot}
                        label={f.label}
                        value={dayRoutine[slot]}
                        routine={dayRoutine}
                        onIntervalChange={(edge, next) => updateInterval(slot, edge, next)}
                        onToggle={() =>
                          setWeekly((w) => ({
                            ...w,
                            [activeDay]: setOptionalNotApplicable(
                              w[activeDay],
                              slot,
                              !w[activeDay].notApplicable?.[slot],
                            ),
                          }))
                        }
                      />
                    )
                  })}
                </div>
              </div>

              <StartDatePicker
                id="start-date"
                value={startDate}
                weekly={weekly}
                onChange={setStartChoice}
              />

              <div className="row" style={{ gap: '0.55rem', flexWrap: 'wrap' }}>
                <button className="btn btn-ghost" type="button" onClick={() => setStep(3)}>
                  Voltar
                </button>
                <button
                  className="btn btn-primary"
                  type="button"
                  disabled={!isWeeklyRoutineComplete(weekly) || claimBusy}
                  onClick={() => void start()}
                  style={{ flex: 1 }}
                >
                  {claimBusy ? 'Reservando apelido…' : 'Concluir e entrar'}
                </button>
              </div>
            </div>
          )}
        </div>
      </main>
      {phoneAppEl
        ? createPortal(
            <div className="routine-day-pin" key={activeDay} aria-live="polite">
              <p className="routine-day-pin-eyebrow">Editando rotina</p>
              <p className="routine-day-pin-title">{activeMeta.long}</p>
            </div>,
            phoneAppEl,
          )
        : null}
    </div>
  )
}
