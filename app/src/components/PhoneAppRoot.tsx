import type { ReactNode } from 'react'

/** Raiz da UI de celular em tela cheia (PWA / aparelho real), sem a moldura do simulador. */
export function PhoneAppRoot({ children }: { children: ReactNode }) {
  return (
    <div className="phone-app phone-app-native" data-phone-ui="native">
      {children}
    </div>
  )
}
