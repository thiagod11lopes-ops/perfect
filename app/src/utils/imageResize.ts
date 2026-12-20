/** Lado maior máximo (px) da foto de prova enviada à verificação e guardada no aparelho. */
export const PROOF_MAX_SIDE = 1024
/** Qualidade JPEG da foto de prova (0–1). */
export const PROOF_JPEG_QUALITY = 0.8
/** Miniatura guardada no aparelho depois que a carta é aprovada. */
export const THUMB_MAX_SIDE = 200
export const THUMB_JPEG_QUALITY = 0.55

interface LoadedImage {
  source: CanvasImageSource
  width: number
  height: number
  release: () => void
}

async function loadImage(file: File): Promise<LoadedImage> {
  // createImageBitmap respeita a orientação EXIF (fotos de celular em pé não saem deitadas).
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
      return { source: bmp, width: bmp.width, height: bmp.height, release: () => bmp.close() }
    } catch {
      // cai para <img> abaixo
    }
  }

  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.decoding = 'async'
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve()
      img.onerror = () => reject(new Error('Não consegui abrir a foto. Tente outra imagem.'))
      img.src = url
    })
    return {
      source: img,
      width: img.naturalWidth,
      height: img.naturalHeight,
      release: () => URL.revokeObjectURL(url),
    }
  } catch (err) {
    URL.revokeObjectURL(url)
    throw err
  }
}

/** Reduz um data URL de imagem já carregada (ex.: foto de prova) a uma miniatura JPEG. */
export async function dataUrlToThumbnail(
  dataUrl: string,
  maxSide: number = THUMB_MAX_SIDE,
  quality: number = THUMB_JPEG_QUALITY,
): Promise<string> {
  if (!dataUrl.startsWith('data:image/')) throw new Error('Não é uma imagem.')
  const img = new Image()
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve()
    img.onerror = () => reject(new Error('Não consegui abrir a foto.'))
    img.src = dataUrl
  })
  const w = img.naturalWidth
  const h = img.naturalHeight
  if (w < 1 || h < 1) throw new Error('Imagem inválida.')
  const scale = Math.min(1, maxSide / Math.max(w, h))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(w * scale))
  canvas.height = Math.max(1, Math.round(h * scale))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Não consegui processar a foto neste aparelho.')
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/jpeg', quality)
}

/**
 * Congela o quadro atual da câmera ao vivo e devolve um JPEG (data URL) reduzido.
 * Mantém a proporção; nunca amplia.
 */
export function videoFrameToResizedDataUrl(
  video: HTMLVideoElement,
  maxSide: number = PROOF_MAX_SIDE,
  quality: number = PROOF_JPEG_QUALITY,
  mirror = false,
): string {
  const w = video.videoWidth
  const h = video.videoHeight
  if (w < 1 || h < 1) throw new Error('A câmera ainda não está pronta. Aguarde a imagem aparecer.')
  const scale = Math.min(1, maxSide / Math.max(w, h))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(w * scale))
  canvas.height = Math.max(1, Math.round(h * scale))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Não consegui processar a foto neste aparelho.')
  if (mirror) {
    ctx.translate(canvas.width, 0)
    ctx.scale(-1, 1)
  }
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/jpeg', quality)
}

/**
 * Reduz um arquivo de imagem a um JPEG (data URL). Não é usado para fotos de prova
 * (elas vêm só da câmera ao vivo); fica para tratar imagens já existentes no aparelho.
 */
export async function fileToResizedDataUrl(
  file: File,
  maxSide: number = PROOF_MAX_SIDE,
  quality: number = PROOF_JPEG_QUALITY,
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('O arquivo escolhido não é uma imagem.')
  }

  const image = await loadImage(file)
  try {
    if (image.width < 1 || image.height < 1) {
      throw new Error('Imagem inválida. Tente outra foto.')
    }
    const scale = Math.min(1, maxSide / Math.max(image.width, image.height))
    const width = Math.max(1, Math.round(image.width * scale))
    const height = Math.max(1, Math.round(image.height * scale))

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Não consegui processar a foto neste aparelho.')

    ctx.drawImage(image.source, 0, 0, width, height)
    return canvas.toDataURL('image/jpeg', quality)
  } finally {
    image.release()
  }
}
