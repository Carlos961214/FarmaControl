import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import type { Ficha, Rol, Usuario } from '../api/types'
import { fechaHora, iniciales } from '../utils/formato'
import { IcCerrar, IcGirar, IcLapiz } from './iconos'

const CARGO: Record<Rol, string> = { auxiliar: 'Auxiliar de farmacia', regente: 'Regente de farmacia', administrador: 'Administrador' }
const ROL_CORTO: Record<Rol, string> = { auxiliar: 'Auxiliar', regente: 'Regente', administrador: 'Admin.' }

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
/** «1998-03-14» → «14 mar 1998», sin pasar por zonas horarias */
const dia = (f?: string) => {
  if (!f) return undefined
  const [a, m, d] = f.split('-')
  return `${d} ${MESES[Number(m) - 1]} ${a}`
}

interface Props {
  persona: Usuario
  drogueria: string
  correo: string
  foto: string
  ficha: Ficha
  soyYo: boolean
  editar: () => void
  /** El interruptor de activar, cuando aplica */
  interruptor?: ReactNode
}

export function Carnet({ persona, drogueria, correo, foto, ficha, soyYo, editar, interruptor }: Props) {
  const [girado, setGirado] = useState(false)
  const caja = useRef<HTMLDivElement>(null)
  const girar = () => {
    setGirado((g) => !g)
    // Se levanta y se inclina mientras da la vuelta
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      caja.current?.animate?.([{ transform: 'none' }, { transform: 'translateY(-16px) scale(1.035) rotate(-2.2deg)', offset: 0.45 }, { transform: 'none' }], { duration: 650, easing: 'ease-in-out' })
    }
  }
  // Tocar el carnet lo voltea, salvo que se toque uno de sus botones
  const tocar = (e: MouseEvent) => {
    if (!(e.target as HTMLElement).closest('button')) girar()
  }
  const datos: [string, string | undefined][] = [
    ['Cédula', ficha.cedula],
    ['Nacimiento', dia(ficha.nacimiento)],
    ['Tipo de sangre', ficha.rh],
    ['Celular', ficha.celular],
    ['EPS', ficha.eps],
    ['ARL', ficha.arl],
    ['Ingresó', dia(ficha.ingreso)],
    ['Usuario', persona.usuario],
  ]
  const emergencia = [ficha.emergenciaNombre, ficha.emergenciaCelular].filter(Boolean).join(' · ')
  return (
    <div ref={caja} className="carnet-caja">
      <div className={`carnet${girado ? ' girado' : ''}${persona.activo ? '' : ' apagado'}`} onClick={tocar}>
        <div className="cara frente" inert={girado}>
          <i className="holo" aria-hidden="true" />
          <span className="ranura" aria-hidden="true" />
          <div className="cab"><b>{drogueria}</b></div>
          <button type="button" className="lapiz" aria-label={`Editar ${persona.nombre}`} onClick={editar}><IcLapiz size={18} /></button>
          <div className="foto">{foto ? <img src={foto} alt="" /> : <span>{iniciales(persona.nombre)}</span>}</div>
          <h2>{persona.nombre}</h2>
          <span className="cargo">{CARGO[persona.rol]}{soyYo && ' · tú'}</span>
          {!persona.activo && <span className="baja">Desactivado</span>}
          <button type="button" className="pista" aria-label={`Ver los datos de ${persona.nombre}`} onClick={girar}><IcGirar size={16} />Toca para ver los datos</button>
        </div>
        <div className="cara atras" inert={!girado}>
          <i className="holo" aria-hidden="true" />
          <span className="ranura" aria-hidden="true" />
          <div className="cab"><b>Datos del empleado</b></div>
          <dl>
            {datos.map(([n, v]) => <div key={n}><dt>{n}</dt><dd>{v || '—'}</dd></div>)}
            <div className="ancho"><dt>Correo</dt><dd>{correo || '—'}</dd></div>
          </dl>
          <div className="sos"><span>En caso de emergencia</span><b>{emergencia || 'Sin contacto registrado'}</b></div>
          <div className="barras" aria-hidden="true" />
          <div className="ingreso">
            <span>Último ingreso: {persona.ultimoIngreso ? fechaHora(persona.ultimoIngreso) : 'nunca'}{persona.debeCambiarPassword && persona.activo ? ' · clave temporal' : ''}</span>
            {interruptor}
          </div>
          <button type="button" className="pista" aria-label={`Volver al frente del carnet de ${persona.nombre}`} onClick={girar}><IcGirar size={16} />Volver al frente</button>
        </div>
      </div>
    </div>
  )
}

/** El carnet pequeño de la lista (dos por fila): solo el frente; al tocarlo se abre grande. */
export function CarnetMini({ persona, foto, soyYo, abrir, editar }: Pick<Props, 'persona' | 'foto' | 'soyYo' | 'editar'> & { abrir: () => void }) {
  return (
    <div className={`mini${persona.activo ? '' : ' apagado'}`}>
      <button type="button" className="mini-abrir" onClick={abrir}>
        <i className="holo" aria-hidden="true" />
        <span className="ranura" aria-hidden="true" />
        <span className="cab" aria-hidden="true" />
        <span className="foto">{foto ? <img src={foto} alt="" /> : <span aria-hidden="true">{iniciales(persona.nombre)}</span>}</span>
        <strong>{persona.nombre}</strong>
        <span className="cargo">{ROL_CORTO[persona.rol]}{soyYo && ' · tú'}</span>
        <span className="pista">{persona.activo ? <><IcGirar size={13} />Ver carnet</> : 'Desactivado'}</span>
      </button>
      <button type="button" className="lapiz" aria-label={`Editar ${persona.nombre}`} onClick={editar}><IcLapiz size={16} /></button>
    </div>
  )
}

/** Ventana centrada con el carnet grande; se cierra con la ✕, tocando fuera o con Escape. */
export function VerCarnet({ titulo, cerrar, children }: { titulo: string; cerrar: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
    return () => d?.close()
  }, [])
  return (
    <dialog ref={ref} className="carnet-modal" aria-label={titulo} onCancel={(e) => { e.preventDefault(); cerrar() }} onClick={(e) => { if (e.target === e.currentTarget) cerrar() }}>
      {children}
      <button type="button" className="cerrar-carnet" aria-label="Cerrar carnet" onClick={cerrar}><IcCerrar size={20} /></button>
    </dialog>
  )
}
