import { useEffect, useState } from 'react'

// Data de nascimento sempre em DD/MM/AAAA, digitada. O <input type="date">
// segue o idioma do navegador: no Chrome em inglês aparecia MM/DD/AAAA.
// O valor guardado continua AAAA-MM-DD; incompleta ou inválida = ''.

function paraTela(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  return m ? `${m[3]}/${m[2]}/${m[1]}` : ''
}

function mascara(texto: string): string {
  const d = texto.replace(/\D/g, '').slice(0, 8)
  if (d.length <= 2) return d
  if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`
  return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`
}

function paraIso(tela: string): string {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(tela)
  if (!m) return ''
  const [dia, mes, ano] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const d = new Date(ano, mes - 1, dia)
  if (d.getFullYear() !== ano || d.getMonth() !== mes - 1 || d.getDate() !== dia) return ''
  if (ano < 1900 || d > new Date()) return ''
  return `${m[3]}-${m[2]}-${m[1]}`
}

export function CampoNascimento({
  value,
  onChange,
  className,
}: {
  value: string
  onChange: (iso: string) => void
  className?: string
}) {
  const [tela, setTela] = useState(() => paraTela(value))

  // Valor que muda por fora (ficha preenchida pelo cadastro do grupo)
  useEffect(() => {
    if (paraIso(tela) !== value) setTela(paraTela(value))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])

  const completa = tela.length === 10
  const invalida = completa && !paraIso(tela)

  return (
    <>
      <input
        type="text"
        inputMode="numeric"
        autoComplete="bday"
        placeholder="DD/MM/AAAA"
        maxLength={10}
        value={tela}
        onChange={(e) => {
          const t = mascara(e.target.value)
          setTela(t)
          onChange(paraIso(t))
        }}
        className={className}
      />
      {invalida && <p className="mt-1 text-xs text-red-300">Data inválida. Use dia/mês/ano, por exemplo 25/03/1990.</p>}
    </>
  )
}
