import { Capacitor } from '@capacitor/core'
import type { ReminderItem } from '../data/calendarExport'

/**
 * Lembretes de cartas.
 * - "native": app instalado com Capacitor (Android/iOS) → notificações LOCAIS agendadas no sistema;
 *   tocam com o app fechado e não dependem de servidor.
 * - "web": navegador/PWA → só disparam enquanto o app estiver aberto ou em segundo plano
 *   (limitação do navegador sem servidor de push).
 * - "none": aparelho sem suporte.
 */
export type NotifyChannel = 'native' | 'web' | 'none'
export type ReminderPermission = 'granted' | 'denied' | 'default' | 'unsupported'

const KEY = 'zero-ao-topo-notif-v1'
export const REMINDERS_EVENT = 'zat-reminders-change'
/** Horizonte de agendamento por canal (horas). */
export const NATIVE_HORIZON_H = 48
export const WEB_HORIZON_H = 6
const MAX_NATIVE = 60

interface LocalNotificationsPlugin {
  checkPermissions(): Promise<{ display: string }>
  requestPermissions(): Promise<{ display: string }>
  getPending(): Promise<{ notifications: { id: number }[] }>
  cancel(opts: { notifications: { id: number }[] }): Promise<void>
  schedule(opts: {
    notifications: { id: number; title: string; body: string; schedule: { at: Date; allowWhileIdle?: boolean } }[]
  }): Promise<unknown>
}

let nativeCache: LocalNotificationsPlugin | null | undefined

/**
 * Plugin nativo de notificações locais (só dentro do app Capacitor).
 * `globalThis.__zatNativeNotifications` é um gancho de teste: permite simular o canal nativo no navegador.
 */
async function nativePlugin(): Promise<LocalNotificationsPlugin | null> {
  const injected = (globalThis as { __zatNativeNotifications?: LocalNotificationsPlugin }).__zatNativeNotifications
  if (injected) return injected
  if (!Capacitor.isNativePlatform()) return null
  if (nativeCache === undefined) {
    try {
      nativeCache = (await import('@capacitor/local-notifications')).LocalNotifications as unknown as LocalNotificationsPlugin
    } catch {
      nativeCache = null
    }
  }
  return nativeCache
}

function isNative(): boolean {
  return (
    !!(globalThis as { __zatNativeNotifications?: unknown }).__zatNativeNotifications || Capacitor.isNativePlatform()
  )
}
export function notifyChannel(): NotifyChannel {
  if (isNative()) return 'native'
  if (typeof window !== 'undefined' && 'Notification' in window) return 'web'
  return 'none'
}

export function remindersEnabled(): boolean {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

export function setRemindersEnabled(on: boolean) {
  try {
    if (on) localStorage.setItem(KEY, '1')
    else localStorage.removeItem(KEY)
  } catch {
    // ignore
  }
  window.dispatchEvent(new Event(REMINDERS_EVENT))
}

export async function reminderPermission(): Promise<ReminderPermission> {
  const native = await nativePlugin()
  if (native) {
    const r = await native.checkPermissions().catch(() => null)
    return r?.display === 'granted' ? 'granted' : r?.display === 'denied' ? 'denied' : 'default'
  }
  if (typeof window !== 'undefined' && 'Notification' in window) {
    return Notification.permission as ReminderPermission
  }
  return 'unsupported'
}

export async function requestReminderPermission(): Promise<ReminderPermission> {
  const native = await nativePlugin()
  if (native) {
    const r = await native.requestPermissions().catch(() => null)
    return r?.display === 'granted' ? 'granted' : 'denied'
  }
  if (typeof window !== 'undefined' && 'Notification' in window) {
    const p = await Notification.requestPermission().catch(() => 'denied' as NotificationPermission)
    return p as ReminderPermission
  }
  return 'unsupported'
}

const webTimers = new Map<number, number>()

/** Quantidade de lembretes do navegador aguardando disparo (útil em testes). */
export function pendingWebReminders(): number {
  return webTimers.size
}

async function showWeb(item: Pick<ReminderItem, 'id' | 'title' | 'body'>) {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return
  const options: NotificationOptions = {
    body: item.body,
    tag: `zat-${item.id}`,
    icon: `${import.meta.env?.BASE_URL ?? '/'}icons/icon-192.png`,
  }
  try {
    const reg = await navigator.serviceWorker?.getRegistration?.()
    if (reg) {
      await reg.showNotification(item.title, options)
      return
    }
  } catch {
    // cai para o construtor
  }
  try {
    new Notification(item.title, options)
  } catch {
    // alguns navegadores móveis só aceitam via service worker
  }
}

/** Cancela tudo o que foi agendado por este módulo. */
export async function clearReminders() {
  webTimers.forEach((t) => window.clearTimeout(t))
  webTimers.clear()
  const native = await nativePlugin()
  if (native) {
    const pending = await native.getPending().catch(() => ({ notifications: [] }))
    if (pending.notifications.length) await native.cancel({ notifications: pending.notifications }).catch(() => undefined)
  }
}

/** Substitui os lembretes agendados pelo plano informado. Devolve quantos ficaram agendados. */
export async function applyReminders(items: ReminderItem[], now: number = Date.now()): Promise<number> {
  await clearReminders()
  const native = await nativePlugin()
  if (native) {
    const list = items.slice(0, MAX_NATIVE).map((i) => ({
      id: i.id,
      title: i.title,
      body: i.body,
      schedule: { at: i.at, allowWhileIdle: true },
    }))
    if (list.length) await native.schedule({ notifications: list }).catch(() => undefined)
    return list.length
  }
  if (typeof window === 'undefined' || !('Notification' in window) || Notification.permission !== 'granted') return 0
  let count = 0
  for (const item of items) {
    const delay = item.at.getTime() - now
    if (delay <= 0 || delay > WEB_HORIZON_H * 3_600_000) continue
    webTimers.set(
      item.id,
      window.setTimeout(() => {
        webTimers.delete(item.id)
        void showWeb(item)
      }, delay),
    )
    count++
  }
  return count
}
