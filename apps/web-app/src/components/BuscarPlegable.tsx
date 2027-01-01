import { useRef, useState } from 'react'
import { IcBuscar, IcCerrar } from './iconos'

/** Solo se ve la lupa; al tocarla se despliega la barra y con la ✕ se vuelve a recoger. */
export function BuscarPlegable({ valor, cambiar, texto, resumen }: { valor: string; cambiar: (v: string) => void; texto: string; resumen: string }) {
  // Si ya había algo escrito (al volver de editar), se muestra abierta
  const [abierta, setAbierta] = useState(!!valor)
  const campo = useRef<HTMLInputElement>(null)
  const lupa = useRef<HTMLButtonElement>(null)
  const abrir = () => {
    setAbierta(true)
    // El teclado del celular solo sale si el foco se pide dentro del mismo toque
    campo.current?.focus()
  }
  const cerrar = () => {
    cambiar('')
    setAbierta(false)
    lupa.current?.focus()
  }
  return (
    <div className={`buscar-plegable${abierta ? ' abierta' : ''}`}>
      <span className="resumen">{resumen}</span>
      <div className="caja">
        <button ref={lupa} type="button" aria-label="Buscar" aria-expanded={abierta} onClick={abrir}><IcBuscar size={20} /></button>
        <input ref={campo} type="search" enterKeyHint="search" value={valor} placeholder={texto} aria-label={texto} tabIndex={abierta ? 0 : -1}
          onChange={(e) => cambiar(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') cerrar() }} />
        <button type="button" className="cerrar" aria-label="Cerrar búsqueda" tabIndex={abierta ? 0 : -1} onClick={cerrar}><IcCerrar size={18} /></button>
      </div>
    </div>
  )
}
