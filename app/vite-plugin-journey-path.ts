import { execSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import type { Plugin } from 'vite'

type Body = {
  version: 1
  points: { x: number; y: number; week: number }[]
  dayMarks: number[]
}

function isBody(v: unknown): v is Body {
  if (!v || typeof v !== 'object') return false
  const o = v as Body
  return o.version === 1 && Array.isArray(o.points) && Array.isArray(o.dayMarks) && o.dayMarks.length === 28
}

function readJson(req: import('http').IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    req.on('data', (c) => chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c)))
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'))
      } catch (e) {
        reject(e)
      }
    })
    req.on('error', reject)
  })
}

/** DEV: grava journeyProgressPath.ts, commit e push. */
export function journeyPathSavePlugin(): Plugin {
  return {
    name: 'perfect-journey-path-save',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (req.url?.split('?')[0] !== '/__dev/save-journey-path') return next()
        if (req.method !== 'POST') {
          res.statusCode = 405
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify({ ok: false, message: 'POST only' }))
          return
        }
        try {
          const body = await readJson(req)
          if (!isBody(body) || body.points.length < 2) {
            res.statusCode = 400
            res.setHeader('Content-Type', 'application/json')
            res.end(JSON.stringify({ ok: false, message: 'Payload inválido' }))
            return
          }
          const file = path.resolve(server.config.root, 'src/data/journeyProgressPath.ts')
          const finalSrc = `/**
 * Pista oficial do progresso (linha preta + neon).
 * Fonte no build; em runtime o app tenta Firebase e cai aqui se falhar.
 * Gerada pelo modo DEV “Traçar caminho 1–28”.
 */
import type { JourneyProgressPt } from './journeyPathDraw'

export type JourneyProgressPathDoc = {
  version: 1
  dayMarks: number[]
  points: JourneyProgressPt[]
  updatedAt?: string
}

const RAW = ${JSON.stringify({ version: 1, dayMarks: body.dayMarks, points: body.points })} as const

export const BUNDLED_JOURNEY_PROGRESS_PATH: JourneyProgressPathDoc = {
  version: 1,
  dayMarks: [...RAW.dayMarks],
  points: RAW.points.map((p) => ({
    x: p.x,
    y: p.y,
    week: p.week as 1 | 2 | 3 | 4,
  })),
}
`
          fs.writeFileSync(file, finalSrc, 'utf8')

          const repoRoot = path.resolve(server.config.root, '..')
          try {
            execSync('git add app/src/data/journeyProgressPath.ts', { cwd: repoRoot, stdio: 'pipe' })
            execSync('git commit -m "Mapa: atualiza pista oficial de progresso (traçado DEV)"', {
              cwd: repoRoot,
              stdio: 'pipe',
            })
            execSync('git push origin HEAD', { cwd: repoRoot, stdio: 'pipe' })
          } catch (gitErr) {
            const msg = gitErr instanceof Error ? gitErr.message : String(gitErr)
            res.statusCode = 200
            res.setHeader('Content-Type', 'application/json')
            res.end(
              JSON.stringify({
                ok: true,
                message: `Arquivo salvo; git falhou: ${msg.slice(0, 180)}`,
              }),
            )
            return
          }

          res.statusCode = 200
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify({ ok: true }))
        } catch (e) {
          res.statusCode = 500
          res.setHeader('Content-Type', 'application/json')
          res.end(
            JSON.stringify({
              ok: false,
              message: e instanceof Error ? e.message : 'Erro ao salvar',
            }),
          )
        }
      })
    },
  }
}
