/**
 * Tradução para português do Brasil da tela de filmagem do WorkoutVision (iframe same-origin).
 * Escopo: somente a tela "Film" (antes de enviar o vídeo). As demais telas continuam como estão.
 * Os textos do WorkoutVision estão em inglês; aqui cada texto conhecido é trocado pelo equivalente em português.
 */

const EXACT: Record<string, string> = {
  // Barra superior
  'Test version': 'Versão de teste',
  Back: 'Voltar',
  'Change exercise': 'Trocar de exercício',
  Beta: 'Beta',
  // Ângulo de filmagem
  'Filmed from the side': 'Filmado de lado',
  'Filmed from the front': 'Filmado de frente',
  'Side (90°)': 'De lado (90°)',
  'Front (0°)': 'De frente (0°)',
  // Enquadramento
  'whole body, feet included': 'corpo inteiro, pés incluídos',
  'working arm facing the lens, head to hips': 'braço que trabalha voltado para a lente, da cabeça aos quadris',
  'head to hips, both arms in frame': 'da cabeça aos quadris, os dois braços no quadro',
  // Legenda do desenho
  'The framing of the reference set': 'O enquadramento da série de referência',
  'Illustration of the movement, for guidance only.': 'Ilustração do movimento, apenas como orientação.',
  'A similar movement, from the guide. Drawings: Everkinetic, via bryllim/workout-guide, CC BY-SA 4.0.':
    'Um movimento parecido, do guia. Desenhos: Everkinetic, via bryllim/workout-guide, CC BY-SA 4.0.',
  'The movement, from the guide. Drawings: Everkinetic, via bryllim/workout-guide, CC BY-SA 4.0.':
    'O movimento, do guia. Desenhos: Everkinetic, via bryllim/workout-guide, CC BY-SA 4.0.',
  // Nível do exercício
  'Experimental: we are still learning this exercise': 'Experimental: ainda estamos aprendendo a contar este exercício',
  // Passos
  'Stand the phone upright at your side, so it sees you in profile.':
    'Apoie o celular em pé ao seu lado, para que ele veja você de perfil.',
  'Stand the phone at your side, working arm facing the lens.':
    'Apoie o celular ao seu lado, com o braço que trabalha voltado para a lente.',
  'Stand the phone upright, facing you.': 'Apoie o celular em pé, de frente para você.',
  'Your whole body in the frame, feet included.': 'Seu corpo inteiro no quadro, pés incluídos.',
  'At least head to hips in the frame, hands included.': 'Pelo menos da cabeça aos quadris no quadro, mãos incluídas.',
  'The whole set, from rest back to rest, then two more seconds.':
    'A série inteira, do repouso ao repouso, mais dois segundos.',
  // Ações
  'Record my set': 'Gravar minha série',
  'Choose a video': 'Escolher um vídeo',
  'Try with a sample set': 'Testar com uma série de exemplo',
  'Loading sample set…': 'Carregando a série de exemplo…',
  'Could not load the sample video.': 'Não foi possível carregar o vídeo de exemplo.',
  // Privacidade
  'The video stays on your phone.': 'O vídeo fica no seu celular.',
  'The camera’s picture stays on your phone: it is neither recorded nor sent.':
    'A imagem da câmera fica no seu celular: ela não é gravada nem enviada.',
  // Modo de contagem (não oferecido no app, por garantia)
  'How to count': 'Como contar',
  Video: 'Vídeo',
  Live: 'Ao vivo',
}

type Rule = [RegExp, (...m: string[]) => string]

const RULES: Rule[] = [
  [/^Camera tilt: (\d+)° · Aligned$/, (_, n) => `Inclinação da câmera: ${n}° · Alinhado`],
  [/^Camera tilt: (\d+)° · Tilt phone upright$/, (_, n) => `Inclinação da câmera: ${n}° · Deixe o celular em pé`],
]

export function translateFilmText(text: string): string | null {
  const trimmed = text.trim()
  if (!trimmed) return null
  const exact = EXACT[trimmed]
  if (exact !== undefined) return text.replace(trimmed, exact)
  for (const [re, fn] of RULES) {
    const m = re.exec(trimmed)
    if (m) return text.replace(trimmed, fn(...m))
  }
  return null
}

const ATTRS = ['aria-label', 'title', 'placeholder', 'alt']

export function installWorkoutVisionPt(doc: Document, win: Window, opts: { exerciseLabel?: string }): () => void {
  const Obs = (win as Window & typeof globalThis).MutationObserver
  const NodeFilterRef = (win as Window & typeof globalThis).NodeFilter

  const translateTextNode = (node: Node) => {
    const value = node.nodeValue
    if (!value) return
    const next = translateFilmText(value)
    if (next !== null && next !== value) node.nodeValue = next
  }

  const translateAttrs = (el: Element) => {
    for (const a of ATTRS) {
      const v = el.getAttribute(a)
      if (!v) continue
      const next = translateFilmText(v)
      if (next !== null && next !== v) el.setAttribute(a, next)
    }
  }

  const walk = (root: Node) => {
    if (root.nodeType === 3) {
      translateTextNode(root)
      return
    }
    if (root.nodeType !== 1) return
    translateAttrs(root as Element)
    const tw = doc.createTreeWalker(root, NodeFilterRef.SHOW_TEXT | NodeFilterRef.SHOW_ELEMENT)
    let n = tw.nextNode()
    while (n) {
      if (n.nodeType === 3) translateTextNode(n)
      else translateAttrs(n as Element)
      n = tw.nextNode()
    }
  }

  // O nome do exercício na tela de filmagem vem do próprio app (já em português).
  const fixTitle = () => {
    const label = opts.exerciseLabel?.trim()
    if (!label) return
    const h = doc.querySelector('.film-screen h2.title')
    if (h && h.textContent !== label) h.textContent = label
  }

  const run = () => {
    walk(doc.body)
    fixTitle()
  }

  try {
    doc.documentElement.lang = 'pt-BR'
  } catch {
    /* sem document */
  }

  const observer = new Obs((mutations) => {
    for (const m of mutations) {
      if (m.type === 'childList') m.addedNodes.forEach(walk)
      else if (m.type === 'characterData') translateTextNode(m.target)
      else if (m.type === 'attributes') translateAttrs(m.target as Element)
    }
    fixTitle()
  })
  observer.observe(doc.body, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ATTRS,
  })
  run()

  return () => observer.disconnect()
}
