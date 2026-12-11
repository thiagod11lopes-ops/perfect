import { useEffect, useState } from 'react'

type NumberDraftInputProps = {
  id?: string
  value: number
  min: number
  max?: number
  /** Chamado só quando o texto digitado é um inteiro válido dentro de min–max. */
  onCommit: (value: number) => void
}

/**
 * Campo numérico livre para edição: dá para apagar tudo e digitar do zero (no celular o número
 * não "gruda" no campo). Só aplica o valor quando ele é válido; ao sair do campo, volta ao último
 * valor válido se o texto ficou vazio ou fora do intervalo.
 */
export function NumberDraftInput({ id, value, min, max, onCommit }: NumberDraftInputProps) {
  const [draft, setDraft] = useState(String(value))
  const [focused, setFocused] = useState(false)

  // Acompanha mudanças externas (ex.: relógio de teste), mas nunca atropela a digitação.
  useEffect(() => {
    if (!focused) setDraft(String(value))
  }, [value, focused])

  return (
    <input
      id={id}
      type="number"
      inputMode="numeric"
      min={min}
      max={max}
      step={1}
      value={draft}
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false)
        setDraft(String(value))
      }}
      onChange={(e) => {
        const text = e.target.value
        setDraft(text)
        if (text.trim() === '') return
        const n = Number(text)
        if (!Number.isInteger(n) || n < min || (max !== undefined && n > max)) return
        onCommit(n)
      }}
    />
  )
}
