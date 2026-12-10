"""Gera app/public/coin.png: moeda dourada com o boneco + seta do logo (sem a moldura e sem as barras).

Uso: python app/scripts/make-coin-icon.py
"""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as ndi
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / 'public' / 'logo.jpg'
OUT = ROOT / 'public' / 'coin.png'
N = 512  # tamanho final (exibido em 12–96 px; 512 mantém nitidez em telas retina)

img = Image.open(SRC).convert('RGB')
W = img.size[0]
a = np.asarray(img).astype(np.float32)
r, g, b = a[..., 0], a[..., 1], a[..., 2]

# Laranja do boneco: R alto, G médio, B baixo
orange = (r > 170) & (r - b > 90) & (g > 40) & (g < 250)

yy, xx = np.mgrid[0:W, 0:W]
cx = cy = W / 2
rad = np.hypot(xx - cx, yy - cy)

# Fecha buracos pequenos e mantém só os componentes do boneco (corpo+seta, cabeça, cauda).
# Descarta o anel laranja da moldura: componentes que encostam nas bordas da imagem.
orange = ndi.binary_closing(orange, iterations=3)
lab, n = ndi.label(orange)
objs = ndi.find_objects(lab)
sizes = ndi.sum(orange, lab, range(1, n + 1))
keep = np.zeros_like(orange)
for i, s in enumerate(sizes, start=1):
    if s < 1500:
        continue
    sy, sx = objs[i - 1]
    cxm, cym = (sx.start + sx.stop) / 2, (sy.start + sy.stop) / 2
    # anel: componentes cujo centro de caixa fica longe do centro da logo, em arco fino
    d_edge = min(sx.start, sy.start, W - sx.stop, W - sy.stop)
    if d_edge < 0.1 * W and (sx.stop - sx.start < 0.2 * W or sy.stop - sy.start < 0.2 * W):
        continue
    if d_edge < 0.1 * W and s < 15000 and np.hypot(cxm - cx, cym - cy) > 0.3 * W:
        continue
    keep |= lab == i
keep = ndi.binary_fill_holes(keep)

# Tira o arco fino do anel que encosta na ponta da seta: abre (remove o que é fino) e
# recupera só as pontas legítimas com uma dilatação geodésica curta.
core = ndi.binary_opening(keep, structure=np.ones((3, 3)), iterations=7)
keep = ndi.binary_propagation(core, mask=keep, iterations=16) if False else (
    ndi.binary_dilation(core, structure=np.ones((3, 3)), iterations=16) & keep
)

# Bordas lisas (a foto JPG tem textura): suaviza e binariza de novo.
soft = ndi.gaussian_filter(keep.astype(np.float32), 3.0)
keep = soft > 0.5

mask = Image.fromarray((keep * 255).astype(np.uint8))
bbox = mask.getbbox()
print('bbox', bbox)
mask = mask.crop(bbox)

# Moeda
S = 4  # supersampling
C = N * S
coin = Image.new('RGBA', (C, C), (0, 0, 0, 0))
d = ImageDraw.Draw(coin)


def radial(size, inner, outer, cxr=0.36, cyr=0.3, rr=0.9):
    """Gradiente radial simples entre duas cores."""
    y, x = np.mgrid[0:size, 0:size].astype(np.float32)
    t = np.clip(np.hypot(x - cxr * size, y - cyr * size) / (rr * size), 0, 1)[..., None]
    arr = np.array(inner, np.float32) * (1 - t) + np.array(outer, np.float32) * t
    return Image.fromarray(arr.astype(np.uint8), 'RGB')


# Aro dourado
rim = radial(C, (255, 232, 150), (150, 98, 20))
m_rim = Image.new('L', (C, C), 0)
ImageDraw.Draw(m_rim).ellipse((0, 0, C - 1, C - 1), fill=255)
coin.paste(rim, (0, 0), m_rim)

# Sulco escuro + miolo grafite (dá contraste ao boneco dourado, como no logo original)
groove = int(C * 0.055)
d.ellipse((groove, groove, C - groove, C - groove), fill=(92, 58, 8, 255))
inner = int(C * 0.075)
core = radial(C, (58, 58, 62), (14, 14, 16), 0.4, 0.3, 0.85)
m_core = Image.new('L', (C, C), 0)
ImageDraw.Draw(m_core).ellipse((inner, inner, C - inner, C - inner), fill=255)
coin.paste(core, (0, 0), m_core)

# Boneco dourado
box = int(C * 0.66)
mw, mh = mask.size
scale = box / max(mw, mh)
fig_m = mask.resize((max(1, int(mw * scale)), max(1, int(mh * scale))), Image.LANCZOS)
fw, fh = fig_m.size
grad = Image.new('RGB', (fw, fh))
ga = np.zeros((fh, fw, 3), np.float32)
t = np.linspace(0, 1, fh)[:, None]
top, mid, bot = np.array([255, 240, 170]), np.array([245, 190, 55]), np.array([170, 112, 22])
for c in range(3):
    ga[..., c] = np.where(t < 0.45, top[c] + (mid[c] - top[c]) * (t / 0.45), mid[c] + (bot[c] - mid[c]) * ((t - 0.45) / 0.55))
grad = Image.fromarray(ga.astype(np.uint8), 'RGB')
px = (C - fw) // 2
py = (C - fh) // 2

# sombra suave
shadow = Image.new('L', (C, C), 0)
shadow.paste(fig_m, (px + int(C * 0.008), py + int(C * 0.012)))
shadow = shadow.filter(ImageFilter.GaussianBlur(C * 0.008))
black = Image.new('RGBA', (C, C), (0, 0, 0, 200))
coin.paste(black, (0, 0), shadow)

coin.paste(grad, (px, py), fig_m)

coin = coin.resize((N, N), Image.LANCZOS)
coin.save(OUT, optimize=True)
print('ok', OUT)
