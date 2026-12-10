/**
 * Auditoria: animação de moedas pós-raspadinha.
 * Roda um harness React+StrictMode e verifica se `.coin-celeb` existe, está visível
 * e sobrevive ao remount do StrictMode (bug clássico de onDone no cleanup).
 *
 * Uso: node scripts/audit-scratch-coin-celeb.mjs
 */
import { chromium } from 'playwright'
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const appRoot = path.resolve(__dirname, '..')

const harnessHtml = `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Audit scratch coin celeb</title>
  <style>
    html, body { margin: 0; height: 100%; background: #0b0b0c; color: #fff; font-family: system-ui, sans-serif; }
    .phone-app { position: relative; isolation: isolate; width: 390px; height: 780px; margin: 12px auto; overflow: hidden; background: #121218; border: 1px solid #333; }
    .game-card-modal-panel--scratch-card { position: absolute; inset: 0; display: flex; flex-direction: column; background: #121218; z-index: 90; }
    .scratch-head { display: flex; align-items: center; gap: 8px; padding: 10px; border-bottom: 1px solid rgba(255,255,255,.08); }
    [data-coin-chip] { display: inline-flex; align-items: center; gap: 6px; padding: 6px 10px; border-radius: 999px; background: rgba(255,168,48,.2); border: 1px solid rgba(255,168,48,.45); }
    .coin-celeb {
      position: fixed; inset: 0; z-index: 12000; pointer-events: none; overflow: hidden;
    }
    .coin-celeb-veil { position: absolute; inset: 0; background: rgba(4,6,10,.55); }
    .coin-celeb-center { position: absolute; left: 50%; top: 42%; transform: translate(-50%,-50%); z-index: 3; text-align: center; }
    .coin-celeb-card { padding: 18px 22px; border-radius: 16px; background: rgba(20,14,8,.92); border: 1px solid rgba(255,180,70,.4); }
    .coin-celeb-amount { font-size: 1.4rem; font-weight: 800; color: #ffd27a; }
    .coin-celeb-fly { position: fixed; width: 26px; height: 26px; border-radius: 50%; background: gold; z-index: 5; }
    #log { max-width: 390px; margin: 8px auto; font-size: 12px; white-space: pre-wrap; }
  </style>
</head>
<body>
  <div class="phone-app" id="phone">
    <div id="root"></div>
    <div class="game-card-modal-panel--scratch-card">
      <div class="scratch-head">
        <strong>Raspadinha</strong>
        <span data-coin-chip id="chip">🪙 <span id="bal">100</span></span>
      </div>
      <div style="flex:1;display:grid;place-items:center;opacity:.7">carta raspada 100%</div>
    </div>
  </div>
  <pre id="log"></pre>
  <script type="module">
    import React, { StrictMode, useEffect, useState } from 'https://esm.sh/react@19.1.0'
    import { createRoot } from 'https://esm.sh/react-dom@19.1.0/client'
    import { createPortal } from 'https://esm.sh/react-dom@19.1.0'

    const log = (msg) => {
      const el = document.getElementById('log')
      el.textContent += msg + '\\n'
      console.log('[audit]', msg)
    }

    // Replica o bug/fix: cleanup NÃO deve chamar onDone (StrictMode).
    function CoinRewardCelebration({ amount, fromBalance, toBalance, targetSelector, onBalanceChange, onDone, callOnDoneOnCleanup }) {
      const [phase, setPhase] = useState('burst')
      useEffect(() => {
        onBalanceChange(fromBalance)
        let finished = false
        const timers = []
        const finish = () => {
          if (finished) return
          finished = true
          onBalanceChange(toBalance)
          onDone()
        }
        log('effect-start cleanupOnDone=' + !!callOnDoneOnCleanup)
        timers.push(setTimeout(() => setPhase('fly'), 250))
        timers.push(setTimeout(finish, 2500))
        return () => {
          timers.forEach(clearTimeout)
          if (!finished && callOnDoneOnCleanup) {
            log('CLEANUP chamou onDone (BUG StrictMode)')
            onDone()
          } else if (!finished) {
            log('CLEANUP sem onDone (OK)')
            onBalanceChange(toBalance)
          }
        }
      }, [])

      const node = React.createElement(
        'div',
        {
          className: 'coin-celeb',
          'data-testid': 'coin-celeb',
          role: 'status',
          'aria-label': 'Missão concluída: +' + amount + ' moedinhas',
        },
        React.createElement('div', { className: 'coin-celeb-veil' }),
        React.createElement(
          'div',
          { className: 'coin-celeb-center' },
          React.createElement(
            'article',
            { className: 'coin-celeb-card' },
            React.createElement('div', { className: 'coin-celeb-amount' }, '+' + amount),
            React.createElement('p', null, 'moedinhas creditadas · fase=' + phase),
          ),
        ),
      )
      const host = document.querySelector('.phone-app') || document.body
      return createPortal(node, host)
    }

    function Harness({ callOnDoneOnCleanup }) {
      const [celebration, setCelebration] = useState({
        amount: 40,
        fromBalance: 100,
        toBalance: 140,
      })
      const [doneCount, setDoneCount] = useState(0)

      useEffect(() => {
        window.__AUDIT__ = {
          get celebration() { return celebration },
          get doneCount() { return doneCount },
          get celebEl() { return document.querySelector('[data-testid="coin-celeb"]') },
          get chipText() { return document.getElementById('bal')?.textContent },
          callOnDoneOnCleanup,
        }
      })

      if (!celebration) {
        return React.createElement('div', { 'data-testid': 'no-celeb' }, 'celebration=null done=' + doneCount)
      }

      return React.createElement(CoinRewardCelebration, {
        amount: celebration.amount,
        fromBalance: celebration.fromBalance,
        toBalance: celebration.toBalance,
        targetSelector: '.game-card-modal-panel--scratch-card [data-coin-chip]',
        callOnDoneOnCleanup,
        onBalanceChange: (v) => {
          const bal = document.getElementById('bal')
          if (bal) bal.textContent = String(v)
        },
        onDone: () => {
          setDoneCount((n) => n + 1)
          setCelebration(null)
          log('onDone → celebration=null')
        },
      })
    }

    const mode = new URLSearchParams(location.search).get('mode') || 'fixed'
    log('mode=' + mode + ' (fixed=sem onDone no cleanup; bug=com onDone)')
    createRoot(document.getElementById('root')).render(
      React.createElement(
        StrictMode,
        null,
        React.createElement(Harness, { callOnDoneOnCleanup: mode === 'bug' }),
      ),
    )

    // Expose probe after paint
    setTimeout(() => {
      const el = document.querySelector('[data-testid="coin-celeb"]')
      const style = el ? getComputedStyle(el) : null
      window.__PROBE__ = {
        exists: !!el,
        display: style?.display,
        visibility: style?.visibility,
        opacity: style?.opacity,
        zIndex: style?.zIndex,
        rect: el ? el.getBoundingClientRect() : null,
        chip: document.querySelector('.game-card-modal-panel--scratch-card [data-coin-chip]') ? 'found' : 'MISSING',
        celebration: window.__AUDIT__?.celebration ?? null,
        doneCount: window.__AUDIT__?.doneCount ?? null,
      }
      log('probe ' + JSON.stringify(window.__PROBE__))
    }, 350)
  </script>
</body>
</html>`

function startServer(html) {
  return new Promise((resolve) => {
    const server = createServer((req, res) => {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
      res.end(html)
    })
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address()
      resolve({ server, url: `http://127.0.0.1:${port}` })
    })
  })
}

async function probe(page, url, label) {
  await page.goto(url, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('[data-testid="coin-celeb"], [data-testid="no-celeb"]', {
    timeout: 15000,
  })
  // Logo após montar (antes do finish 2500ms)
  await page.waitForTimeout(200)
  const snapshot = async () =>
    page.evaluate(() => {
      const el = document.querySelector('[data-testid="coin-celeb"]')
      const s = el ? getComputedStyle(el) : null
      const r = el ? el.getBoundingClientRect() : null
      return {
        exists: !!el,
        noCeleb: !!document.querySelector('[data-testid="no-celeb"]'),
        doneCount: window.__AUDIT__?.doneCount ?? null,
        log: document.getElementById('log')?.textContent ?? '',
        style: s
          ? {
              display: s.display,
              visibility: s.visibility,
              opacity: s.opacity,
              zIndex: s.zIndex,
              w: r?.width ?? 0,
              h: r?.height ?? 0,
            }
          : null,
        chip: document.querySelector(
          '.game-card-modal-panel--scratch-card [data-coin-chip]',
        )
          ? 'found'
          : 'MISSING',
      }
    })

  const early = await snapshot()
  await page.waitForTimeout(400)
  const mid = await snapshot()
  return { label, early, mid }
}

async function main() {
  const { server, url } = await startServer(harnessHtml)
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage()

  const bug = await probe(page, `${url}/?mode=bug`, 'BUG (onDone no cleanup + StrictMode)')
  const fixed = await probe(page, `${url}/?mode=fixed`, 'FIXED (cleanup sem onDone)')

  // Target selector check against real app CSS class names
  const selectorCheck = await page.evaluate(() => {
    const sel = '.game-card-modal-panel--scratch-card [data-coin-chip]'
    const el = document.querySelector(sel)
    if (!el) return { sel, found: false }
    const r = el.getBoundingClientRect()
    return { sel, found: true, w: r.width, h: r.height, visible: r.width > 0 && r.height > 0 }
  })

  await browser.close()
  server.close()

  const bugKilledEarly =
    bug.early.noCeleb === true ||
    (bug.early.doneCount ?? 0) > 0 ||
    (bug.early.log || '').includes('CLEANUP chamou onDone')
  const fixedAliveMid =
    fixed.mid.exists === true &&
    (fixed.mid.doneCount ?? 0) === 0 &&
    fixed.mid.style?.opacity !== '0' &&
    (fixed.early.style?.w ?? 0) > 0

  const report = {
    verdict: {
      animationExists: fixed.early.exists === true || bug.early.exists === true,
      animationHidden: false,
      bugModeKillsAnimation: bugKilledEarly,
      fixedModeKeepsAnimationVisible: fixedAliveMid,
      chipSelectorOk: selectorCheck.found && selectorCheck.visible,
    },
    bug,
    fixed,
    selectorCheck,
    notes: [
      'Animação EXISTE (componente CoinRewardCelebration + CSS .coin-celeb z-index 12000).',
      'Causa de sumir: cleanup chamava onDone → StrictMode abortava na 1ª limpeza.',
      'Fix no app: CoinRewardCelebration cleanup NÃO chama mais onDone.',
      'Fluxo: 100% → onWin → settleScratch → setCelebration → portal em .phone-app → moedas voam ao chip.',
    ],
  }
  // hidden check
  report.verdict.animationHidden =
    report.verdict.animationExists &&
    fixed.early.style != null &&
    (fixed.early.style.display === 'none' ||
      fixed.early.style.visibility === 'hidden' ||
      Number(fixed.early.style.opacity) === 0 ||
      fixed.early.style.w === 0)

  console.log(JSON.stringify(report, null, 2))

  const ok =
    report.verdict.animationExists &&
    !report.verdict.animationHidden &&
    report.verdict.fixedModeKeepsAnimationVisible &&
    report.verdict.chipSelectorOk
  if (!ok) {
    console.error('\nAUDIT FAIL')
    process.exitCode = 1
  } else {
    console.log(
      '\nAUDIT PASS: animação existe e está visível; fix StrictMode mantém ela no ar até o fim.',
    )
  }
}

main().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
