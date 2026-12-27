// Piezas del diseño empresarial. Sus estilos están en diseno.css.
import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import * as api from '../api/store'
import type { Producto } from '../api/types'
import FotoProducto from './FotoProducto'
import { infoFoto } from './fotoInfo'
import { Tile } from './ui'
import { IcBuscar } from './iconos'

export function Encabezado({ titulo, bajada, children }: { titulo: ReactNode; bajada?: ReactNode; children?: ReactNode }) {
  return (
    <div className="d-cab">
      <div>
        <h1 className="t-barra">{titulo}</h1>
        {bajada && <p className="t-sobra">{bajada}</p>}
      </div>
      {children && <div className="d-acc">{children}</div>}
    </div>
  )
}

/** Acciones de la pantalla en la cabecera del celular (solo mientras la pantalla está a la vista). */
export function EnBarra({ children }: { children: ReactNode }) {
  const [donde, setDonde] = useState<HTMLElement | null>(null)
  useEffect(() => {
    setDonde(document.getElementById('barra-acciones'))
    return () => setDonde(null)
  }, [])
  return donde ? createPortal(children, donde) : null
}

export function Tarjeta({ titulo, nota, children, className = '' }: { titulo?: ReactNode; nota?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`d-tj ${className}`}>
      {(titulo || nota) && (
        <div className="d-tj-cab">
          {titulo && <h2>{titulo}</h2>}
          {nota}
        </div>
      )}
      {children}
    </section>
  )
}

export function Buscar({ valor, cambiar, texto = 'Producto, principio o lote' }: { valor: string; cambiar: (v: string) => void; texto?: string }) {
  return (
    <label className="d-buscar">
      <IcBuscar size={20} />
      <input type="search" value={valor} placeholder={texto} aria-label={texto} onChange={(e) => cambiar(e.target.value)} />
    </label>
  )
}

export function Filtros<T extends string>({ etiqueta, opciones, valor, elegir }: { etiqueta: string; opciones: [T, string][]; valor: T; elegir: (v: T) => void }) {
  return (
    <div className="d-filtros" role="group" aria-label={etiqueta}>
      {opciones.map(([v, t]) => (
        <button key={v} type="button" aria-pressed={valor === v} onClick={() => elegir(v)}>{t}</button>
      ))}
    </div>
  )
}

export function Pildora({ tono = 'mu', children }: { tono?: 'ok' | 'wa' | 'ba' | 'in' | 'mo' | 'mu'; children: ReactNode }) {
  return <span className={`d-p ${tono}`}>{children}</span>
}

/** Foto del producto en su recuadro blanco; al tocarla se abre en grande. */
export function Miniatura({ producto, size = 68 }: { producto: Producto | undefined; size?: number }) {
  return (
    <span className="d-foto" style={{ width: size, height: size }}>
      {producto?.imagenUrl
        ? <FotoProducto src={producto.imagenUrl} nombre={producto.nombreComercial} size={size - 6} info={infoFoto(producto)} />
        : <Tile texto={producto?.nombreComercial ?? '—'} />}
    </span>
  )
}

export const principios = (p: Producto) =>
  p.principios.map((x) => `${x.nombre} ${String(x.concentracion).replace('.', ',')} ${x.unidad}`).join(' + ')

export const presentacion = (p: Producto) => `${api.nombreForma(p)}, ${api.textoPresentacion(p).replace(/^Caja/, 'caja')}`
