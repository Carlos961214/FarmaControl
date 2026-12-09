// Panel de dictado: escucha el lote o la fecha de vencimiento y lo convierte al formato del
// formulario. Si solo hay una interpretación la pone de una vez; si hay varias, se escoge.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { fecha as formatoFecha, hoyISO } from '../utils/formato'
import { escuchar, fechasDeVoz, opcionesLoteDeVoz, type Escucha } from '../utils/voz'
import type { CampoLote, LoteConocido } from './EscanerTexto'
import { IcCerrar } from './iconos'

interface Opcion { valor: string; etiqueta: string; detalle?: string }

export default function DictadoVoz({ campo, lotesConocidos, alElegir, cerrar }: {
  campo: CampoLote
  lotesConocidos: LoteConocido[]
  alElegir: (valor: string) => void
  cerrar: () => void
}) {
  const [fase, setFase] = useState<'escuchando' | 'elegir' | 'nada' | 'error'>('escuchando')
  const [oido, setOido] = useState('')
  const [opciones, setOpciones] = useState<Opcion[]>([])
  const [error, setError] = useState('')
  const escucha = useRef<Escucha | null>(null)
  const [seg, setSeg] = useState(0)
  const [cerrando, setCerrando] = useState(false)
  const props = useRef({ alElegir, cerrar, lotesConocidos })
  props.current = { alElegir, cerrar, lotesConocidos }

  const empezar = () => {
    setOido('')
    setOpciones([])
    setFase('escuchando')
    escucha.current?.cancelar()
    escucha.current = escuchar({
      alOir: setOido,
      alFallar: (m) => { setError(m); setFase('error') },
      alTerminar: (alternativas) => {
        const conocidos = props.current.lotesConocidos
        let ops: Opcion[]
        if (campo === 'lote') {
          const lotes = opcionesLoteDeVoz(alternativas)
          // Un lote ya registrado del producto es la opción más probable
          lotes.sort((a, b) => Number(conocidos.some((l) => l.codigo === b)) - Number(conocidos.some((l) => l.codigo === a)))
          ops = lotes.map((l) => ({ valor: l, etiqueta: l, detalle: conocidos.some((k) => k.codigo === l) ? 'Ya registrado' : undefined }))
          const conocido = lotes.find((l) => conocidos.some((k) => k.codigo === l))
          if (conocido) ops = [{ valor: conocido, etiqueta: conocido }]
        } else {
          // Las otras «alternativas» del reconocedor suelen ser oídas de más: una fecha ya
          // vencida no puede ser el vencimiento de lo que llega
          const hoy = hoyISO()
          const vistas = new Map<string, Opcion>()
          for (const a of alternativas) {
            for (const f of fechasDeVoz(a)) {
              if (f.fecha < hoy) continue
              if (!vistas.has(f.fecha)) vistas.set(f.fecha, { valor: f.fecha, etiqueta: formatoFecha(f.fecha), detalle: f.soloMes ? 'Solo mes y año: último día del mes' : undefined })
            }
          }
          ops = [...vistas.values()].slice(0, 4)
        }
        if (ops.length === 1) {
          navigator.vibrate?.(50)
          props.current.alElegir(ops[0].valor)
          props.current.cerrar()
          return
        }
        setOpciones(ops)
        setFase(ops.length ? 'elegir' : 'nada')
      },
    })
  }

  useEffect(() => {
    empezar()
    return () => escucha.current?.cancelar()
    // Empieza a escuchar al abrir
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Cronómetro de la grabación, como en la app de Claude
  useEffect(() => {
    if (fase !== 'escuchando') return
    setSeg(0)
    const t = window.setInterval(() => setSeg((v) => v + 1), 1000)
    return () => window.clearInterval(t)
  }, [fase])

  const cerrarAnimado = () => {
    setCerrando(true)
    window.setTimeout(cerrar, 160)
  }

  const titulo = campo === 'lote' ? 'Dicta el número de lote' : 'Dicta la fecha de vencimiento'
  const ejemplo = campo === 'lote'
    ? 'Letra por letra y luego los números: «a, be, ce, uno, dos, tres». Para la B di «be larga» y para la V «ve corta».'
    : '«Marzo de 2027», «15 de marzo de 2027» o «03 2027».'

  return createPortal(
    <div className={`voz-fondo${cerrando ? ' sale' : ''}`} role="presentation" onClick={(e) => { if (e.target === e.currentTarget) cerrarAnimado() }}>
      <div className="voz" role="dialog" aria-modal="true" aria-label={titulo}>
        <div className="voz-cab">
          <b>{titulo}</b>
          <button type="button" className="b g sm" aria-label="Cerrar dictado" onClick={cerrarAnimado}><IcCerrar size={18} /></button>
        </div>

        {fase === 'escuchando' && (
          <>
            <button type="button" className="voz-mic on" aria-label="Terminar de dictar" onClick={() => escucha.current?.detener()}>
              <MicIcono />
            </button>
            <div className={`voz-onda${oido ? ' oye' : ''}`} aria-hidden="true">
              {Array.from({ length: 21 }, (_, i) => <i key={i} style={{ animationDelay: `${(i * 97) % 640}ms` }} />)}
            </div>
            <p className="voz-tiempo" aria-hidden="true">{Math.floor(seg / 60)}:{String(seg % 60).padStart(2, '0')}</p>
            <p className="voz-oido" aria-live="polite">{oido || 'Escuchando…'}</p>
            <p className="voz-ej">{ejemplo}</p>
          </>
        )}

        {fase === 'elegir' && (
          <>
            <p className="voz-oido">Oí «{oido}». ¿Cuál es?</p>
            <div className="voz-opciones">
              {opciones.map((o) => (
                <button key={o.valor} type="button" className="voz-opcion" onClick={() => { props.current.alElegir(o.valor); cerrar() }}>
                  <b className={campo === 'lote' ? 'mono' : ''}>{o.etiqueta}</b>
                  {o.detalle && <span>{o.detalle}</span>}
                </button>
              ))}
            </div>
          </>
        )}

        {fase === 'nada' && (
          <div className="msg ba" role="alert">
            <span>{oido ? <>No entendí «{oido}» como {campo === 'lote' ? 'un lote' : 'una fecha'}.</> : 'No se escuchó nada.'} Intenta de nuevo. {ejemplo}</span>
          </div>
        )}
        {fase === 'error' && <div className="msg ba" role="alert"><span>{error}</span></div>}

        {fase !== 'escuchando' && (
          <div className="voz-acciones">
            <button type="button" className="b g" onClick={cerrar}>Escribirlo</button>
            {fase !== 'error' && <button type="button" className="b p" onClick={empezar}><MicIcono size={16} /> Dictar de nuevo</button>}
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}

export function MicIcono({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7" />
    </svg>
  )
}
