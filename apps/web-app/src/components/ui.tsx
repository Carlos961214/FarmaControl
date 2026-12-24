// Piezas visuales compartidas. Las clases vienen de design.css (CSS de los mockups).
import { useId, type ReactNode } from 'react'
import { Link as RouterLink } from 'react-router-dom'
import type { Lote } from '../api/types'
import { diasRestantes, fecha, iniciales } from '../utils/formato'
import { conAviso, fechaCuarentena } from '../api/store'

export { Marca } from './iconos'

export function Logo({ claro = false, size = 16 }: { claro?: boolean; size?: number }) {
  return <b style={{ fontSize: size, fontWeight: 600, letterSpacing: '-0.01em', color: claro ? '#fff' : '#2E4A4F' }}>FarmaControl</b>
}

export function Panel({ titulo, subtitulo, acciones, children, sinPadding, className }: {
  titulo?: ReactNode
  subtitulo?: ReactNode
  acciones?: ReactNode
  children: ReactNode
  sinPadding?: boolean
  className?: string
}) {
  return (
    <div className={className ? `pn ${className}` : 'pn'}>
      {(titulo || acciones) && (
        <div className="ph">
          <div>
            {titulo && <h2>{titulo}</h2>}
            {subtitulo && <p>{subtitulo}</p>}
          </div>
          {acciones}
        </div>
      )}
      {sinPadding ? children : <div className="pb">{children}</div>}
    </div>
  )
}

export type Tono = 'ok' | 'wa' | 'ba' | 'in' | 'mu' | 'dk'

export function Tag({ tono = 'mu', children }: { tono?: Tono; children: ReactNode }) {
  return <span className={`t ${tono}`}>{children}</span>
}

export function Encabezado({ titulo, descripcion, acciones, antetitulo }: {
  titulo: ReactNode
  descripcion?: ReactNode
  acciones?: ReactNode
  antetitulo?: ReactNode
}) {
  return (
    <div className="hd">
      <div>
        {antetitulo && <div className="ey">{antetitulo}</div>}
        <h1>{titulo}</h1>
        {descripcion && <p>{descripcion}</p>}
      </div>
      {acciones && <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{acciones}</div>}
    </div>
  )
}

export function Indicadores({ items }: { items: { etiqueta: string; valor: ReactNode; nota?: ReactNode }[] }) {
  return (
    <div className="ks">
      {items.map((it) => (
        <div key={it.etiqueta}>
          <span>{it.etiqueta}</span>
          <b>{it.valor}</b>
          {it.nota && <small>{it.nota}</small>}
        </div>
      ))}
    </div>
  )
}

export function Mono({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={className ? `mono ${className}` : 'mono'}>{children}</span>
}

const coloresAvatar = ['#2E4A4F', '#2C6DB0', '#8F5B00', '#6B4FA0', '#2E4A4F']

export function Avatar({ nombre, size = 28 }: { nombre: string; size?: number }) {
  const idx = [...nombre].reduce((s, ch) => s + ch.charCodeAt(0), 0) % coloresAvatar.length
  return (
    <span className="av" style={{ background: coloresAvatar[idx], width: size, height: size, fontSize: size * 0.39 }}>
      {iniciales(nombre)}
    </span>
  )
}

const coloresTile = ['#2E4A4F', '#2C6DB0', '#C2410C', '#7A5AC2', '#0E7490', '#B4235A']

/** Cuadrito con la inicial del producto. El color se reparte por nombre, como en los mockups. */
export function Tile({ texto }: { texto: string }) {
  const idx = [...texto].reduce((s, ch) => s + ch.charCodeAt(0), 0) % coloresTile.length
  return <span className="tile" style={{ background: coloresTile[idx] }}>{texto.charAt(0).toUpperCase()}</span>
}

export function Producto({ nombre, detalle }: { nombre: ReactNode; detalle?: ReactNode }) {
  return (
    <div className="pc">
      <Tile texto={typeof nombre === 'string' ? nombre : '·'} />
      <div>
        <b>{nombre}</b>
        {detalle && <small>{detalle}</small>}
      </div>
    </div>
  )
}

export function EstadoLoteTag({ lote }: { lote: Lote }) {
  if (lote.estado === 'vencido') return <Tag tono="dk">Vencido</Tag>
  if (lote.estado === 'cuarentena') return <Tag tono="ba">Cuarentena</Tag>
  if (lote.estado === 'devuelto') return <Tag tono="mu">Devuelto</Tag>
  if (lote.estado === 'agotado') return <Tag tono="mu">Agotado</Tag>
  if (lote.retenido) return <Tag tono="wa">Retenido · faltante</Tag>
  if (conAviso(lote)) return <Tag tono="wa">Aviso</Tag>
  return <Tag tono="ok">Disponible</Tag>
}

/** Posición en la pista de 365 días: 0–30 ocupa 20%, 31–90 otro 25%, el resto 55%. */
function posicionVence(d: number): number {
  if (d <= 0) return 100
  if (d <= 30) return (d / 30) * 20
  if (d <= 90) return 20 + ((d - 30) / 60) * 25
  return Math.min(100, 45 + (d - 90) * 0.2)
}

/** Barra de vencimiento con los tres tramos y el detalle al pasar el cursor. */
export function Vence({ lote }: { lote: Lote }) {
  const tipId = useId()
  const d = diasRestantes(lote.fechaVencimiento)
  const vencido = lote.estado === 'vencido' || d < 0
  const encuarentena = lote.estado === 'cuarentena'
  const tono = vencido ? 'dk' : d <= 30 ? 'ba' : d <= 90 ? 'wa' : 'ok'
  const pos = posicionVence(d)
  const fc = fechaCuarentena(lote)
  const dfc = diasRestantes(fc)

  const titulo = vencido ? 'Vencido en la farmacia' : encuarentena ? 'En cuarentena' : d <= 90 ? 'Aviso: vence pronto' : 'Disponible'

  return (
    <span
      className={`vb s-${tono}`}
      tabIndex={0}
      aria-describedby={tipId}
      aria-label={`${vencido ? `Vencido hace ${Math.abs(d)} días` : `${d} días restantes`}. ${titulo}.`}
    >
      <span className="dn" aria-hidden="true">
        {vencido ? 'vencido' : d}
        <small>{vencido ? `hace ${Math.abs(d)} d` : 'días'}</small>
      </span>
      <span className="tip" id={tipId} role="tooltip">
        <b>{titulo}</b>
        <span className="tip-tiempo">
          <span>Tiempo restante</span>
          <span className="dn">
            {vencido ? 'vencido' : d}
            <small>{vencido ? `hace ${Math.abs(d)} d` : 'días'}</small>
          </span>
        </span>
        <span className="trk" aria-hidden="true">
          <i className="z z1" />
          <i className="z z2" />
          <i className="z z3" />
          <b className="fl" style={{ width: `${pos.toFixed(1)}%` }} />
          {!vencido && <em className="dt" style={{ left: `${pos.toFixed(1)}%` }} />}
        </span>
        <span className="rw"><span>Vence</span>{fecha(lote.fechaVencimiento)}</span>
        <span className="rw"><span>{vencido ? 'Venció hace' : 'Días restantes'}</span>{vencido ? `${Math.abs(d)} días` : d}</span>
        {vencido ? (
          <span className="rw"><span>Estado</span>Vencido · incidente</span>
        ) : encuarentena && lote.cuarentenaDesde ? (
          <span className="rw"><span>En cuarentena desde</span>{fecha(lote.cuarentenaDesde)}</span>
        ) : (
          <span className="rw"><span>Cuarentena el</span>{fecha(fc)} · en {dfc} días</span>
        )}
        <span className="lg2">
          <span><i style={{ background: '#D9483B' }} />0–30</span>
          <span><i style={{ background: '#D08A0E' }} />31–90</span>
          <span><i style={{ background: '#2E4A4F' }} />más de 90</span>
        </span>
      </span>
    </span>
  )
}

/** Solo la píldora de días, sin tooltip: para tarjetas tocables en el celular. */
export function DiasChip({ lote }: { lote: Lote }) {
  const d = diasRestantes(lote.fechaVencimiento)
  const vencido = lote.estado === 'vencido' || d < 0
  const tono = vencido ? 'dk' : d <= 30 ? 'ba' : d <= 90 ? 'wa' : 'ok'
  return (
    <span className={`vb s-${tono}`} style={{ cursor: 'inherit' }} aria-label={vencido ? `Vencido hace ${Math.abs(d)} días` : `${d} días restantes`}>
      <span className="dn" aria-hidden="true">
        {vencido ? 'vencido' : d}
        <small>{vencido ? `hace ${Math.abs(d)} d` : d === 1 ? 'día' : 'días'}</small>
      </span>
    </span>
  )
}

/** Indicador del celular: ícono, valor grande y nota. Si trae ruta, la tarjeta entera es un enlace. */
export function KpiMovil({ icono, etiqueta, valor, nota, tono = 'pr', ruta }: {
  icono: ReactNode
  etiqueta: string
  valor: ReactNode
  nota?: ReactNode
  tono?: 'pr' | 'wa' | 'ba' | 'in'
  ruta?: string
}) {
  const cuerpo = (
    <>
      <span className={`m-kpi-ic ${tono}`}>{icono}</span>
      <b className="num">{valor}</b>
      <span className="m-kpi-lb">{etiqueta}</span>
      {nota && <small>{nota}</small>}
    </>
  )
  return ruta ? <RouterLink to={ruta} className="m-kpi">{cuerpo}</RouterLink> : <div className="m-kpi">{cuerpo}</div>
}

export function Vacio({ children }: { children: ReactNode }) {
  return <div style={{ padding: '40px 0', textAlign: 'center', color: 'var(--mu)', fontSize: 13.5 }}>{children}</div>
}

export function Cantidad({ n }: { n: number }) {
  return <span className={n > 0 ? 'pos' : n < 0 ? 'neg' : 'zero'}>{n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : '0'}</span>
}

/** Dice qué falta para poder continuar: un botón apagado sin explicación parece un error de la app. */
export function Falta({ items }: { items: string[] }) {
  if (items.length === 0) return null
  return <p className="falta" role="status">Para continuar: {items.join(', ')}.</p>
}

/** Reglas visibles desde el inicio, con una marca cuando se cumplen. */
export function Reglas({ items }: { items: { ok: boolean; texto: string }[] }) {
  return (
    <ul className="reglas" aria-label="Requisitos">
      {items.map((r) => <li key={r.texto} className={r.ok ? 'ok' : ''}><i aria-hidden="true">{r.ok ? '✓' : ''}</i>{r.texto}</li>)}
    </ul>
  )
}
