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
    androidScheme: 'https',
  },
  plugins: {
    // Login com o Google nativo (Android). O app autentica pelo SDK web (skipNativeAuth).
    FirebaseAuthentication: {
      skipNativeAuth: true,
      providers: ['google.com'],
    },
  },
}

export default config
