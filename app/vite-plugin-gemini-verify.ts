import type { Plugin } from 'vite'
import { pathToFileURL } from 'node:url'
import path from 'node:path'

function resolveGeminiApiKey(): string {
  return (
    process.env.GEMINI_API_KEY?.trim() ||
    process.env.VITE_GEMINI_API_KEY?.trim() ||
    ''
  )
}

type Core = {
  handleVerifyPhoto: (
    apiKey: string,
    body: Record<string, unknown>,
  ) => Promise<{ approved: boolean; confidence: number; message: string }>
  readJsonBody: (req: NodeJS.ReadableStream) => Promise<Record<string, unknown>>
}

async function loadCore(): Promise<Core> {
  const href = pathToFileURL(
    path.resolve(process.cwd(), '../firebase/functions/src/gemini-core.js'),
  ).href
  return (await import(href)) as Core
}

/** Middleware local: POST /api/verify-photo (chave só no servidor Vite). */
export function geminiVerifyPlugin(): Plugin {
  return {
    name: 'perfect-gemini-verify',
    configureServer(server) {
      let corePromise: Promise<Core> | null = null
      const getCore = () => {
        if (!corePromise) corePromise = loadCore()
        return corePromise
      }

      server.middlewares.use(async (req, res, next) => {
        const url = req.url?.split('?')[0] || ''
        if (url !== '/api/verify-photo') return next()
        if (req.method === 'OPTIONS') {
          res.statusCode = 204
          res.setHeader('Access-Control-Allow-Origin', '*')
          res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
          res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
          res.end()
          return
        }
        if (req.method !== 'POST') {
          res.statusCode = 405
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify({ approved: false, confidence: 0, message: 'Use POST.' }))
          return
        }

        try {
          const { handleVerifyPhoto, readJsonBody } = await getCore()
          const body = await readJsonBody(req)
          const verdict = await handleVerifyPhoto(resolveGeminiApiKey(), body)
          res.statusCode = 200
          res.setHeader('Content-Type', 'application/json')
          res.setHeader('Access-Control-Allow-Origin', '*')
          res.end(JSON.stringify(verdict))
        } catch (err) {
          const detail = err instanceof Error ? err.message : 'erro desconhecido'
          res.statusCode = 200
          res.setHeader('Content-Type', 'application/json')
          res.setHeader('Access-Control-Allow-Origin', '*')
          res.end(
            JSON.stringify({
              approved: false,
              confidence: 0.1,
              unavailable: true,
              message: `Falha na verificação Gemini: ${detail}`,
            }),
          )
        }
      })
    },
  }
}
