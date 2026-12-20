import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useSyncExternalStore } from 'react'
import { AppTourHost } from './components/AppTourHost'
import { OnboardingTestHost } from './components/OnboardingTestHost'
import { ChallengeFinaleHost } from './components/ChallengeFinaleHost'
import { ConsentGate } from './components/ConsentGate'
import { CoinsDisplayProvider } from './components/CoinsDisplay'
import { Layout } from './components/Layout'
import { LoginGate } from './components/LoginGate'
import { MobileLayout } from './components/MobileLayout'
import { PhoneAppRoot } from './components/PhoneAppRoot'
import { PhoneShell } from './components/PhoneShell'
import { ReminderHost } from './components/ReminderHost'
import { Account } from './pages/Account'
import { DataPrivacy } from './pages/DataPrivacy'
import { Admin } from './pages/Admin'
import { Diet } from './pages/Diet'
import { Home } from './pages/Home'
import { Hydration } from './pages/Hydration'
import { Privacy, Terms } from './pages/Legal'
import { LeaderboardSyncHost } from './components/LeaderboardSyncHost'
import { Mission } from './pages/Mission'
import { More } from './pages/More'
import { Ranking } from './pages/Ranking'
import { Onboarding } from './pages/Onboarding'
import { Prize } from './pages/Prize'
import { Progress } from './pages/Progress'
import { Workout } from './pages/Workout'
import { usePhoneUi } from './hooks/usePhoneUi'
import { AppProvider, useApp } from './store/AppContext'
import { hasApi } from './utils/apiConfig'
import { cloudStore } from './utils/cloud'
import { DEV_TOOLS_ENABLED } from './utils/devTools'
import { routerBasename } from './utils/publicUrl'

function requireLogin(): boolean {
  return hasApi() || import.meta.env.PROD
}

function useBase() {
  const { pathname } = useLocation()
  return pathname.startsWith('/celular') ? '/celular' : ''
}

function Guard({ children }: { children: React.ReactNode }) {
  const { state } = useApp()
  const base = useBase()
  const cloud = useSyncExternalStore(cloudStore.subscribe, cloudStore.getSnapshot)
  if (requireLogin() && !cloud.auth) {
    return <Navigate to={base || '/'} replace />
  }
  if (!state.onboardingComplete) {
    return <Navigate to={`${base}/onboarding` || '/onboarding'} replace />
  }
  return children
}

/** No celular/PWA: UI do modo /celular em tela cheia. No desktop largo: layout com sidebar. */
function AdaptiveShell() {
  const phone = usePhoneUi()
  if (phone) {
    return (
      <PhoneAppRoot>
        <MobileLayout />
      </PhoneAppRoot>
    )
  }
  return <Layout />
}

function OnboardingRoute() {
  const { state } = useApp()
  const base = useBase()
  const phone = usePhoneUi()
  const { pathname } = useLocation()
  const home = base || '/'
  const cloud = useSyncExternalStore(cloudStore.subscribe, cloudStore.getSnapshot)
  // Inscrição só depois do login (LoginGate também bloqueia; isto evita atalho por URL).
  if (requireLogin() && !cloud.auth) return <Navigate to={home} replace />
  if (state.onboardingComplete) return <Navigate to={home} replace />
  // Em /celular o PhoneShell já põe .phone-app; na raiz do celular real, nós envolvemos.
  if (phone && !pathname.startsWith('/celular')) {
    return (
      <PhoneAppRoot>
        <Onboarding />
      </PhoneAppRoot>
    )
  }
  return <Onboarding />
}

function AppRoutes() {
  const base = useBase()
  const home = base || '/'

  const appPages = (
    <>
      <Route index element={<Home />} />
      <Route path="hidratacao" element={<Hydration />} />
      <Route path="dieta" element={<Diet />} />
      <Route path="treino" element={<Workout />} />
      <Route path="ranking" element={<Ranking />} />
      <Route path="missao" element={<Mission />} />
      <Route path="progresso" element={<Progress />} />
      <Route path="premio" element={<Prize />} />
      <Route path="conta" element={<Account />} />
      <Route path="dados" element={<DataPrivacy />} />
      <Route path="mais" element={<More />} />
    </>
  )

  return (
    <Routes>
      {/* Painel admin — só em desenvolvimento; em produção cai no "*" */}
      {DEV_TOOLS_ENABLED ? <Route path="/adm" element={<Admin />} /> : null}

      {/* Documentos legais (públicos) */}
      <Route path="/termos" element={<Terms />} />
      <Route path="/privacidade" element={<Privacy />} />

      {/* App principal: no celular usa a mesma UI do /celular; no desktop, sidebar */}
      <Route path="/onboarding" element={<OnboardingRoute />} />
      <Route
        element={
          <Guard>
            <AdaptiveShell />
          </Guard>
        }
      >
        <Route path="/" element={<Home />} />
        <Route path="/hidratacao" element={<Hydration />} />
        <Route path="/dieta" element={<Diet />} />
        <Route path="/treino" element={<Workout />} />
        <Route path="/ranking" element={<Ranking />} />
        <Route path="/missao" element={<Mission />} />
        <Route path="/progresso" element={<Progress />} />
        <Route path="/premio" element={<Prize />} />
        <Route path="/conta" element={<Account />} />
        <Route path="/dados" element={<DataPrivacy />} />
        <Route path="/mais" element={<More />} />
      </Route>

      {/* Celular: moldura no desktop; tela cheia no aparelho real */}
      <Route path="/celular" element={<PhoneShell />}>
        <Route path="termos" element={<Terms />} />
        <Route path="privacidade" element={<Privacy />} />
        <Route path="onboarding" element={<OnboardingRoute />} />
        <Route
          element={
            <Guard>
              <MobileLayout />
            </Guard>
          }
        >
          {appPages}
        </Route>
      </Route>

      <Route
        path="*"
        element={<Navigate to={home === '/' ? '/' : home} replace />}
      />
    </Routes>
  )
}

export default function App() {
  return (
    <AppProvider>
      <ReminderHost />
      <BrowserRouter basename={routerBasename()}>
        <CoinsDisplayProvider>
          <LoginGate>
            <AppRoutes />
            <AppTourHost />
            <OnboardingTestHost />
            <ChallengeFinaleHost />
            <LeaderboardSyncHost />
            <ConsentGate />
          </LoginGate>
        </CoinsDisplayProvider>
      </BrowserRouter>
    </AppProvider>
  )
}
