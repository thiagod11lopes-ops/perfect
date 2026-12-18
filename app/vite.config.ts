import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { geminiVerifyPlugin } from './vite-plugin-gemini-verify.ts'
import { journeyPathSavePlugin } from './vite-plugin-journey-path.ts'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Expõe GEMINI_API_KEY / VITE_GEMINI_API_KEY ao middleware de verificação em dev.
  const env = loadEnv(mode, process.cwd(), '')
  for (const key of ['GEMINI_API_KEY', 'VITE_GEMINI_API_KEY'] as const) {
    if (env[key] && !process.env[key]) process.env[key] = env[key]
  }

  return {
    plugins: [react(), geminiVerifyPlugin(), journeyPathSavePlugin()],
    base: mode === 'ghpages' ? '/perfect/' : '/',
  }
})
