// Câmera falsa para os testes: substitui navigator.mediaDevices.getUserMedia por um fluxo de vídeo
// desenhado num <canvas>. A imagem que a "câmera" mostra é escolhida pelo teste (setFakeCamera).
// Uso: await installFakeCamera(page) ANTES de page.goto; depois takeLivePhoto(page, buffer).

/** Instala a câmera falsa na página (use antes de navegar). */
export async function installFakeCamera(page) {
  await page.addInitScript(() => {
    const st = (window.__fakeCam = { image: null, calls: 0, deny: null, live: 0 })
    const md = navigator.mediaDevices ?? {}
    if (!navigator.mediaDevices) Object.defineProperty(navigator, 'mediaDevices', { value: md, configurable: true })
    md.getUserMedia = async () => {
      st.calls++
      if (st.deny) throw new DOMException('câmera negada pelo teste', st.deny)
      const W = 360
      const H = 480
      const canvas = document.createElement('canvas')
      canvas.width = W
      canvas.height = H
      const ctx = canvas.getContext('2d')
      let img = null
      if (st.image) {
        img = new Image()
        await new Promise((resolve, reject) => {
          img.onload = resolve
          img.onerror = reject
          img.src = st.image
        })
      }
      const paint = () => {
        if (img) {
          ctx.drawImage(img, 0, 0, W, H)
        } else {
          ctx.fillStyle = '#345'
          ctx.fillRect(0, 0, W, H)
          ctx.fillStyle = '#fc0'
          ctx.fillRect(40 + (st.calls % 7) * 20, 60, 120, 120)
        }
      }
      paint()
      const stream = canvas.captureStream(10)
      const timer = setInterval(paint, 100)
      st.live++
      const [track] = stream.getVideoTracks()
      const stop = track.stop.bind(track)
      track.stop = () => {
        clearInterval(timer)
        st.live = Math.max(0, st.live - 1)
        stop()
      }
      return stream
    }
  })
}

/** Define a imagem (PNG/JPEG em Buffer) que a câmera falsa vai mostrar nas próximas aberturas. */
export async function setFakeCamera(page, buffer, mime = 'image/png') {
  const dataUrl = `data:${mime};base64,${buffer.toString('base64')}`
  await page.evaluate((url) => {
    window.__fakeCam.image = url
  }, dataUrl)
}

/** Faz o usuário abrir a câmera e tirar a foto (o botão só libera quando há imagem ao vivo). */
export async function takeLivePhoto(page, buffer) {
  if (buffer) await setFakeCamera(page, buffer)
  await page.getByRole('button', { name: 'Abrir câmera' }).click()
  await page.locator('[data-camera-overlay]').waitFor()
  await page.locator('.photo-camera-shutter:not([disabled])').waitFor()
  await page.getByRole('button', { name: 'Tirar foto' }).click()
}

/** Confirma o resultado da conferência na tela da câmera (botão OK + animação). */
export async function ackPhotoVerify(page, timeout = 25_000) {
  await page.locator('[data-photo-verify-ok]').waitFor({ timeout })
  await page.locator('[data-photo-verify-ok]').click()
  await page.waitForTimeout(350)
}

/** Espera a animação + IA, confirma OK na câmera e a carta conclui. */
export async function waitPhotoApproved(page, timeout = 25_000) {
  // Piso da animação (~2,2s) usa setTimeout — com page.clock instalado precisa avançar.
  try {
    await page.clock.runFor(2_500)
  } catch {
    /* clock não instalado nesta página */
  }
  await ackPhotoVerify(page, timeout)
  await page.waitForFunction(
    () => {
      const s = JSON.parse(localStorage.getItem('zero-ao-topo-mvp-v1') || '{}')
      return Object.values(s.dayQueues || {})
        .flatMap((q) => q.cards)
        .some((c) => c.status === 'completed')
    },
    null,
    { timeout },
  )
}

/** Foto aprovada: OK na câmera e espera o verso atualizar. */
export async function concludeApprovedPhoto(page, timeout = 25_000) {
  await waitPhotoApproved(page, timeout)
}
