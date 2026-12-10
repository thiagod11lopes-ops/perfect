/** Gerador de foto de teste (canvas). Usado só em desenvolvimento, via import dinâmico sob import.meta.env.DEV. */
export type SimPhotoScene = 'meal' | 'workout' | 'water' | 'habit' | 'pre_gym' | 'story'

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + w, y, x + w, y + h, radius)
  ctx.arcTo(x + w, y + h, x, y + h, radius)
  ctx.arcTo(x, y + h, x, y, radius)
  ctx.arcTo(x, y, x + w, y, radius)
  ctx.closePath()
}

function paintMeal(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const cx = w / 2
  const cy = h * 0.48
  ctx.fillStyle = '#2a2118'
  ctx.beginPath()
  ctx.ellipse(cx, cy + 18, 210, 58, 0, 0, Math.PI * 2)
  ctx.fill()

  ctx.fillStyle = '#d8d0c4'
  ctx.beginPath()
  ctx.ellipse(cx, cy, 200, 200, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#f4efe6'
  ctx.beginPath()
  ctx.ellipse(cx, cy, 168, 168, 0, 0, Math.PI * 2)
  ctx.fill()

  ctx.fillStyle = '#6b3b1f'
  ctx.beginPath()
  ctx.ellipse(cx - 40, cy - 10, 70, 48, -0.3, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#3ecf8e'
  ctx.beginPath()
  ctx.ellipse(cx + 55, cy + 20, 55, 40, 0.4, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#f07000'
  ctx.beginPath()
  ctx.ellipse(cx + 10, cy - 55, 48, 36, 0.1, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#e8c36a'
  ctx.beginPath()
  ctx.ellipse(cx - 20, cy + 55, 60, 28, 0, 0, Math.PI * 2)
  ctx.fill()
}

function paintWorkout(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const cx = w / 2
  const cy = h * 0.48
  ctx.fillStyle = '#1a1a1f'
  ctx.beginPath()
  ctx.ellipse(cx, cy + 110, 160, 28, 0, 0, Math.PI * 2)
  ctx.fill()

  ctx.strokeStyle = '#9a9aa3'
  ctx.lineWidth = 28
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(cx - 120, cy)
  ctx.lineTo(cx + 120, cy)
  ctx.stroke()

  ctx.fillStyle = '#3a3a42'
  drawRoundedRect(ctx, cx - 190, cy - 55, 70, 110, 16)
  ctx.fill()
  drawRoundedRect(ctx, cx + 120, cy - 55, 70, 110, 16)
  ctx.fill()
  ctx.fillStyle = '#f07000'
  drawRoundedRect(ctx, cx - 175, cy - 40, 40, 80, 12)
  ctx.fill()
  drawRoundedRect(ctx, cx + 135, cy - 40, 40, 80, 12)
  ctx.fill()
}

function paintWater(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const cx = w / 2
  const cy = h * 0.5
  ctx.fillStyle = 'rgba(120, 190, 255, 0.35)'
  drawRoundedRect(ctx, cx - 70, cy - 120, 140, 220, 28)
  ctx.fill()
  ctx.strokeStyle = 'rgba(255,255,255,0.45)'
  ctx.lineWidth = 6
  drawRoundedRect(ctx, cx - 70, cy - 120, 140, 220, 28)
  ctx.stroke()
  ctx.fillStyle = 'rgba(90, 170, 255, 0.55)'
  drawRoundedRect(ctx, cx - 58, cy - 20, 116, 108, 18)
  ctx.fill()
}

function paintHabit(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const cx = w / 2
  const cy = h * 0.46
  ctx.fillStyle = '#2a2a30'
  ctx.beginPath()
  ctx.arc(cx, cy - 40, 70, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#3a3a44'
  ctx.beginPath()
  ctx.ellipse(cx, cy + 90, 110, 70, 0, Math.PI, 0)
  ctx.fill()
  ctx.strokeStyle = '#f07000'
  ctx.lineWidth = 10
  ctx.beginPath()
  ctx.arc(cx + 90, cy - 90, 36, 0, Math.PI * 2)
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(cx + 76, cy - 90)
  ctx.lineTo(cx + 88, cy - 78)
  ctx.lineTo(cx + 108, cy - 104)
  ctx.stroke()
}

/** Pessoa com roupa esportiva + garrafa (carta pré-treino). */
function paintPreGym(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const cx = w / 2
  const cy = h * 0.46
  ctx.fillStyle = '#2a2a30'
  ctx.beginPath()
  ctx.arc(cx - 20, cy - 50, 58, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#3ecf8e'
  ctx.beginPath()
  ctx.ellipse(cx - 20, cy + 85, 95, 78, 0, Math.PI, 0)
  ctx.fill()
  ctx.fillStyle = 'rgba(120, 190, 255, 0.45)'
  drawRoundedRect(ctx, cx + 70, cy - 40, 54, 130, 16)
  ctx.fill()
  ctx.strokeStyle = 'rgba(255,255,255,0.45)'
  ctx.lineWidth = 4
  drawRoundedRect(ctx, cx + 70, cy - 40, 54, 130, 16)
  ctx.stroke()
  ctx.fillStyle = 'rgba(90, 170, 255, 0.6)'
  drawRoundedRect(ctx, cx + 76, cy + 10, 42, 70, 10)
  ctx.fill()
}

export function renderSimPhoto(scene: SimPhotoScene, watermark: string) {
  const canvas = document.createElement('canvas')
  canvas.width = 720
  canvas.height = 960
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  const g = ctx.createLinearGradient(0, 0, 0, canvas.height)
  g.addColorStop(0, '#1c1612')
  g.addColorStop(1, '#0b0b0c')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  if (scene === 'meal') paintMeal(ctx, canvas.width, canvas.height)
  else if (scene === 'workout') paintWorkout(ctx, canvas.width, canvas.height)
  else if (scene === 'water') paintWater(ctx, canvas.width, canvas.height)
  else if (scene === 'pre_gym') paintPreGym(ctx, canvas.width, canvas.height)
  else paintHabit(ctx, canvas.width, canvas.height)

  // Marca d'água — horário da captura
  ctx.fillStyle = 'rgba(0,0,0,0.45)'
  drawRoundedRect(ctx, 24, canvas.height - 92, 280, 56, 14)
  ctx.fill()
  ctx.fillStyle = '#fff8f0'
  ctx.font = '700 28px Manrope, sans-serif'
  ctx.fillText(watermark, 42, canvas.height - 54)
  ctx.font = '600 16px Manrope, sans-serif'
  ctx.fillStyle = 'rgba(255,255,255,0.7)'
  ctx.fillText('O seu Melhor · prova', 42, canvas.height - 30)

  return canvas.toDataURL('image/jpeg', 0.92)
}
