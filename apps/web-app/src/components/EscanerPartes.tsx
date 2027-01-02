// Piezas del escáner en el celular: la cámara llena la pantalla y todo flota encima.
import type { ReactNode } from 'react'
import { Objeto3D } from './Objeto3D'
import { IcCerrar } from './iconos'

export function CabEscaner({ objeto, mini, titulo, cerrar, children }: { objeto: string; mini: string; titulo: string; cerrar: () => void; children?: ReactNode }) {
  return (
    <div className="cam-cab">
      <Objeto3D de={objeto} />
      <div><small>{mini}</small><b>{titulo}</b></div>
      {children}
      <button type="button" className="cam-cu" aria-label="Cerrar cámara" onClick={cerrar}><IcCerrar size={20} /></button>
    </div>
  )
}

export function Linterna({ on, alternar, className }: { on: boolean; alternar: () => void; className: string }) {
  return (
    <button type="button" className={`${className}${on ? ' on' : ''}`} aria-label={on ? 'Apagar linterna' : 'Encender linterna'} onClick={alternar}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M13 2L5 14h6l-1 8 8-12h-6z" />
      </svg>
    </button>
  )
}

export const Esquinas = () => <><i /><i /><i /><i /></>

/** Tarjeta con dibujo 3D de la hoja de abajo. */
export function TarjetaEscaner({ objeto, titulo, detalle, destacada, onClick }: { objeto: string; titulo: string; detalle: string; destacada?: boolean; onClick: () => void }) {
  return (
    <button type="button" className={`cam-tj${destacada ? ' destacada' : ''}`} onClick={onClick}>
      <Objeto3D de={objeto} />
      <span><b>{titulo}</b><small>{detalle}</small></span>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
    </button>
  )
}
