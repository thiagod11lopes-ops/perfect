import type { WeekMission } from './types'

export const missions: WeekMission[] = [
  {
    week: 1,
    title: 'Missão do Jejum',
    theme: 'Disciplina',
    summary:
      'Três jejuns noturnos: inicie antes de dormir e encerre após o café no dia seguinte (Seg 6h · Qua 8h · Sex 12h).',
    tasks: [
      { label: 'Segunda → Terça', detail: '6 horas — início à noite, café + check-in de manhã' },
      { label: 'Quarta → Quinta', detail: '8 horas — início à noite, café + check-in de manhã' },
      { label: 'Sexta → Sábado', detail: '12 horas — início à noite, café + check-in de manhã' },
    ],
    validation: 'Conclua "Iniciar Jejum" e "Finalizar Jejum" e a carta-estrela do Story na aba Hoje.',
    records: 3,
  },
  {
    week: 2,
    title: 'Missão da Água',
    theme: 'Hidratação',
    summary: 'Bata a meta diária de água (seu peso × 35 ml) por 7 dias na semana.',
    tasks: [
      { label: 'Meta diária', detail: 'Peso × 35 ml de água' },
      { label: 'Período', detail: '7 dias da semana' },
      { label: 'Validação', detail: '1 registro por dia em que a meta for batida (7 no total)' },
    ],
    validation: 'Conclua as cartas de água e a carta-estrela do Story na aba Hoje.',
    records: 7,
  },
  {
    week: 3,
    title: 'Missão Superação',
    theme: 'Abdominais',
    summary: '4 séries de 20 abdominais remadores — segunda, quarta e sexta.',
    tasks: [
      { label: 'Execução', detail: '4 × 20 abdominais remadores' },
      { label: 'Dias', detail: 'Segunda, quarta e sexta' },
      { label: 'Volume', detail: '80 reps/dia · 240 na semana' },
    ],
    validation:
      'Conclua a carta-estrela "Abdominais remadores" e a carta-estrela do Story na aba Hoje.',
    records: 3,
  },
  {
    week: 4,
    title: 'Energia Coletiva',
    theme: 'Aulas coletivas',
    summary: 'Participe de pelo menos 2 aulas coletivas: spinning, jump, step ou dança.',
    tasks: [
      { label: 'Meta', detail: '2 aulas coletivas na semana' },
      { label: 'Modalidades', detail: 'Spinning, jump, step ou dança' },
      { label: 'Validação', detail: '1 Story por aula (2 registros)' },
    ],
    validation:
      'Conclua a carta-estrela "Aula coletiva" e a carta-estrela do Story na aba Hoje (segunda e quinta).',
    records: 2,
  },
]

export function getMission(week: 1 | 2 | 3 | 4) {
  return missions.find((m) => m.week === week)!
}
