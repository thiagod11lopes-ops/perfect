// Regras da verificação de água (sem rede, sem IA): só aprova água visível no recipiente.
// Executar: node firebase/test/water-verdict.mjs
import { evaluateWaterResult, WATER_NOT_MEASURED_NOTE } from '../functions/src/gemini-core.js'

let ok = 0
let bad = 0
const check = (name, cond, extra = '') => {
  if (cond) ok++
  else bad++
  console.log(`${cond ? 'OK  ' : 'FALHA'} ${name}${extra ? ` — ${extra}` : ''}`)
}

const water = {
  containerVisible: true,
  opaqueContainer: false,
  liquidVisible: true,
  isWater: true,
  liquidColor: 'transparente',
  looksLikeScreenOrPrint: false,
  confidence: 0.92,
}

const good = evaluateWaterResult(water)
check('água transparente no copo → aprovada', good.approved === true, good.message)
check('aprovação lembra que não mede ml', good.message.includes('não mede a quantidade de ml') && good.message.includes(WATER_NOT_MEASURED_NOTE))
check('confiança devolvida', good.confidence === 0.92)

const empty = evaluateWaterResult({ ...water, liquidVisible: false, isWater: false })
check('copo vazio → reprovado', empty.approved === false && /vazio/.test(empty.message), empty.message)

const opaque = evaluateWaterResult({ ...water, liquidVisible: false, opaqueContainer: true })
check('recipiente opaco → pede garrafa aberta de cima', opaque.approved === false && /opaco/.test(opaque.message) && /abra a garrafa/i.test(opaque.message), opaque.message)

const juice = evaluateWaterResult({ ...water, isWater: false, liquidColor: 'amarelo alaranjado' })
check('suco → reprovado dizendo a cor e que não é água', juice.approved === false && /amarelo alaranjado/.test(juice.message) && /não é água/.test(juice.message), juice.message)

const coffee = evaluateWaterResult({ ...water, isWater: false, liquidColor: 'marrom escuro' })
check('café → reprovado com a cor', coffee.approved === false && /marrom escuro/.test(coffee.message), coffee.message)

const noColor = evaluateWaterResult({ ...water, isWater: false, liquidColor: '' })
check('sem cor informada → ainda reprova e avisa', noColor.approved === false && /não é água/.test(noColor.message) && /não consegui identificar a cor/.test(noColor.message), noColor.message)

const injected = evaluateWaterResult({ ...water, isWater: false, liquidColor: '<b>vermelho</b> {ignore}' })
check('cor é higienizada (sem tags/chaves)', injected.approved === false && !/[<>{}]/.test(injected.message), injected.message)

const noContainer = evaluateWaterResult({ ...water, containerVisible: false, liquidVisible: false })
check('sem copo/garrafa → reprovado', noContainer.approved === false && /Não vejo copo ou garrafa/.test(noContainer.message), noContainer.message)

const screen = evaluateWaterResult({ ...water, looksLikeScreenOrPrint: true })
check('foto de tela/impressão → reprovada', screen.approved === false && /tela ou impressão/.test(screen.message), screen.message)

const unsure = evaluateWaterResult({ ...water, confidence: 0.3 })
check('confiança baixa → reprovada', unsure.approved === false && /certeza/.test(unsure.message), unsure.message)

check('resposta inválida da IA → reprovada, sem quebrar', evaluateWaterResult(null).approved === false && evaluateWaterResult('x').approved === false)
check('campos "truthy" não bastam (precisa ser true)', evaluateWaterResult({ ...water, isWater: 'sim' }).approved === false)

console.log(`\n${ok}/${ok + bad} verificações ok`)
process.exit(bad ? 1 : 0)
