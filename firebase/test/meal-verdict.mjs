// Regras da verificação de refeição (sem rede, sem IA): ≥70% do cardápio.
// Executar: node firebase/test/meal-verdict.mjs
import {
  MEAL_MIN_MATCH_RATIO,
  evaluateMealResult,
  matchMealItems,
} from '../functions/src/gemini-core.js'

let ok = 0
let bad = 0
const check = (name, cond, extra = '') => {
  if (cond) ok++
  else bad++
  console.log(`${cond ? 'OK  ' : 'FALHA'} ${name}${extra ? ` — ${extra}` : ''}`)
}

check('limite oficial é 70%', MEAL_MIN_MATCH_RATIO === 0.7)

const expected = [
  { name: 'Arroz integral', amount: '100 g' },
  { name: 'Feijão', amount: '80 g' },
  { name: 'Frango grelhado', amount: '120 g' },
  { name: 'Salada verde', amount: '1 prato' },
  { name: 'Azeite', amount: '1 colher' },
]

const cross = matchMealItems(
  expected.map((i) => i.name),
  ['arroz integral', 'feijao', 'peito de frango grelhado'],
)
check('casa nomes com variação de preparo/acento', cross.matched.length === 3, cross.matched.join(','))
check('lista o que faltou no cruzamento', cross.missing.length === 2, cross.missing.join(','))

const full = evaluateMealResult(
  {
    isFoodPlate: true,
    matchedItems: expected.map((i) => i.name),
    confidence: 0.9,
  },
  expected,
  'Almoço',
)
check('100% → aprovado', full.approved === true && /ok · 100%/.test(full.message), full.message)

const seven = evaluateMealResult(
  {
    isFoodPlate: true,
    matchedItems: ['Arroz integral', 'Feijão', 'Frango grelhado', 'Salada verde'],
    confidence: 0.8,
  },
  expected,
  'Almoço',
)
check('4/5 = 80% → aprovado (≥70%)', seven.approved === true && seven.matchRatio === 0.8, seven.message)
check('aprovado ainda cita o que sobrou sem exigir', /sem exigir agora: Azeite/.test(seven.message), seven.message)

const low = evaluateMealResult(
  {
    isFoodPlate: true,
    matchedItems: ['Arroz integral', 'Feijão'],
    confidence: 0.7,
  },
  expected,
  'Almoço',
)
check('2/5 = 40% → reprovado', low.approved === false && low.matchRatio === 0.4, low.message)
check('reprovado lista itens necessários', /mínimo 70%/.test(low.message) && /Frango grelhado/.test(low.message) && /Salada verde/.test(low.message) && /Azeite/.test(low.message), low.message)

const edge = evaluateMealResult(
  {
    isFoodPlate: true,
    matchedItems: ['Arroz integral', 'Feijão', 'Frango grelhado'],
    // 3/5 = 60%
  },
  expected,
  'Jantar',
)
check('60% → reprovado', edge.approved === false && Math.round(edge.matchRatio * 100) === 60, edge.message)

const notFood = evaluateMealResult(
  { isFoodPlate: false, matchedItems: ['Arroz integral'], message: 'Só vejo a mesa.' },
  expected,
  'Café',
)
check('não é prato → reprovado mesmo com matched', notFood.approved === false && notFood.matchRatio === 0, notFood.message)

const emptyMenu = evaluateMealResult({ isFoodPlate: true, matchedItems: ['x'] }, [], 'Lanche')
check('sem cardápio → reprovado', emptyMenu.approved === false && /cardápio/.test(emptyMenu.message))

const junk = evaluateMealResult(null, expected, 'Ceia')
check('resposta inválida da IA → reprovada, sem quebrar', junk.approved === false)

console.log(`\n${ok}/${ok + bad} verificações ok`)
process.exit(bad ? 1 : 0)
