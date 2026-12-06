import type { CapacitorConfig } from '@capacitor/cli'

/**
 * App nativo (Android/iOS) com WebView. O conteúdo vem de `dist` (build SEM --mode ghpages, base "/").
 * Passo a passo: docs/APK_ANDROID.md e docs/MOBILE_BUILD.md.
 */
const config: CapacitorConfig = {
  appId: 'br.com.zeroaotopo',
  appName: 'Desafio do Zero ao Topo',
  webDir: 'dist',
  server: {
    // Origem https://localhost (já permitida no Worker em ALLOWED_ORIGINS).
    androidScheme: 'https',
  },
}

export default config
