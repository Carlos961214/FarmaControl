// Piezas visuales compartidas del diseño v3.1
import type { ReactNode } from 'react'
import { Box, Tooltip, Typography, type SxProps } from '@mui/material'
import { c, mono } from '../theme'
import type { Lote } from '../api/types'
import { diasRestantes, fecha, iniciales } from '../utils/formato'
import { conAviso, fechaCuarentena } from '../api/store'

export function Logo({ claro = false, size = 15 }: { claro?: boolean; size?: number }) {
  return (
    <Typography component="span" sx={{ fontSize: size, fontWeight: 600, letterSpacing: '-0.01em' }}>
      <Box component="span" sx={{ color: claro ? '#fff' : c.tx }}>Farma</Box>
      <Box component="span" sx={{ color: claro ? '#5FD3A9' : c.pr }}>Control</Box>
    </Typography>
  )
}

export function MarcaIcono({ size = 32 }: { size?: number }) {
  return (
    <Box sx={{ width: size, height: size, borderRadius: '8px', bgcolor: c.pr, display: 'grid', placeItems: 'center', flex: 'none' }}>
      <svg width={size * 0.56} height={size * 0.56} viewBox="0 0 18 18" aria-hidden="true">
        <path d="M6.5 1.5h5v5h5v5h-5v5h-5v-5h-5v-5h5z" fill="#fff" />
      </svg>
    </Box>
  )
}

export function Panel({ titulo, subtitulo, acciones, children, sx, sinPadding }: {
  titulo?: ReactNode
  subtitulo?: ReactNode
  acciones?: ReactNode
  children: ReactNode
  sx?: SxProps
  sinPadding?: boolean
}) {
  return (
    <Box sx={{ bgcolor: c.sf, border: `1px solid ${c.bd}`, borderRadius: '10px', overflow: 'hidden', ...sx }}>
      {(titulo || acciones) && (
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1.25, px: 2.25, py: 1.6, borderBottom: `1px solid ${c.bd2}`, minHeight: 50, flexWrap: 'wrap' }}>
          <Box>
            <Typography variant="h2">{titulo}</Typography>
            {subtitulo && <Typography sx={{ fontSize: 12.5, color: c.mu, mt: '1px' }}>{subtitulo}</Typography>}
          </Box>
          {acciones}
        </Box>
      )}
      <Box sx={{ p: sinPadding ? 0 : 2.25 }}>{children}</Box>
    </Box>
  )
}

export type Tono = 'ok' | 'wa' | 'ba' | 'in' | 'mu' | 'dk'

const tonos: Record<Tono, { bg: string; fg: string; bd: string }> = {
  ok: { bg: c.okb, fg: c.ok, bd: c.okl },
  wa: { bg: c.wab, fg: c.wa, bd: c.wal },
  ba: { bg: c.bab, fg: c.ba, bd: c.bal },
  in: { bg: c.inb, fg: c.in, bd: c.inl },
  mu: { bg: c.mub, fg: c.mu, bd: c.bd },
  dk: { bg: c.ba, fg: '#fff', bd: c.ba },
}

export function Tag({ tono = 'mu', children }: { tono?: Tono; children: ReactNode }) {
  const t = tonos[tono]
  return (
    <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', height: 20, px: '7px', borderRadius: '4px', fontSize: 12, fontWeight: 500, whiteSpace: 'nowrap', bgcolor: t.bg, color: t.fg, border: `1px solid ${t.bd}` }}>
      {children}
    </Box>
  )
}

export function Encabezado({ titulo, descripcion, acciones, antetitulo }: { titulo: ReactNode; descripcion?: ReactNode; acciones?: ReactNode; antetitulo?: ReactNode }) {
  return (
    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 2, flexWrap: 'wrap' }}>
      <Box>
        {antetitulo && <Typography sx={{ fontSize: 12.5, color: c.mu, mb: 0.5 }}>{antetitulo}</Typography>}
        <Typography variant="h1">{titulo}</Typography>
        {descripcion && <Typography sx={{ color: c.mu, fontSize: 13.5, mt: 0.5, maxWidth: 720 }}>{descripcion}</Typography>}
      </Box>
      {acciones && <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>{acciones}</Box>}
    </Box>
  )
}

export function Indicadores({ items }: { items: { etiqueta: string; valor: ReactNode; nota?: ReactNode; tono?: Tono }[] }) {
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', bgcolor: '#fff', border: `1px solid ${c.bd}`, borderRadius: '10px', overflow: 'hidden' }}>
      {items.map((it, i) => (
        <Box key={it.etiqueta} sx={{ px: 2.25, py: 1.75, borderLeft: i ? `1px solid ${c.bd2}` : 0 }}>
          <Typography sx={{ fontSize: 12.5, color: c.mu }}>{it.etiqueta}</Typography>
          <Typography sx={{ fontSize: 24, fontWeight: 600, letterSpacing: '-0.02em', color: it.tono ? tonos[it.tono].fg : c.tx, lineHeight: 1.3 }}>{it.valor}</Typography>
          {it.nota && <Typography sx={{ fontSize: 12, color: c.mu }}>{it.nota}</Typography>}
        </Box>
      ))}
    </Box>
  )
}

export function Mono({ children, sx }: { children: ReactNode; sx?: SxProps }) {
  return <Box component="span" sx={{ fontFamily: mono, fontSize: 12.5, letterSpacing: '-0.01em', ...sx }}>{children}</Box>
}

const coloresAvatar = ['#1E7A62', '#2C6DB0', '#8F5B00', '#6B4FA0', '#14323A']
export function Avatar({ nombre, size = 28 }: { nombre: string; size?: number }) {
  const idx = [...nombre].reduce((s, ch) => s + ch.charCodeAt(0), 0) % coloresAvatar.length
  return (
    <Box sx={{ width: size, height: size, borderRadius: '50%', bgcolor: coloresAvatar[idx], color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: size * 0.39, fontWeight: 600, flex: 'none' }}>
      {iniciales(nombre)}
    </Box>
  )
}

export function Inicial({ texto, size = 32 }: { texto: string; size?: number }) {
  return (
    <Box sx={{ width: size, height: size, borderRadius: '8px', bgcolor: c.prs, color: c.pr, display: 'grid', placeItems: 'center', fontWeight: 600, fontSize: 13, flex: 'none' }}>
      {texto.charAt(0).toUpperCase()}
    </Box>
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

/** Días restantes con la barra de tramos (0–30, 31–90, más de 90) en el tooltip. */
export function Vence({ lote }: { lote: Lote }) {
  const d = diasRestantes(lote.fechaVencimiento)
  const color = d <= 0 ? c.ba : d <= 30 ? c.ba : d <= 90 ? c.wa : c.tx
  const texto = d < 0 ? `vencido hace ${-d} d` : d === 0 ? 'vence hoy' : `${d} días`
  const fc = fechaCuarentena(lote)
  const dfc = diasRestantes(fc)
  const pos = Math.max(0, Math.min(100, d <= 30 ? (d / 30) * 25 : d <= 90 ? 25 + ((d - 30) / 60) * 35 : 60 + Math.min(40, ((d - 90) / 275) * 40)))
  const info = (
    <Box sx={{ p: 0.5, minWidth: 220 }}>
      <Typography sx={{ fontSize: 12 }}>Vence {fecha(lote.fechaVencimiento)}</Typography>
      <Typography sx={{ fontSize: 12 }}>Días restantes {Math.max(0, d)}</Typography>
      <Typography sx={{ fontSize: 12, opacity: 0.8 }}>
        {lote.estado === 'cuarentena' && lote.cuarentenaDesde ? `En cuarentena desde ${fecha(lote.cuarentenaDesde)}` : lote.estado === 'vencido' ? 'Vencido · incidente' : `Cuarentena el ${fecha(fc)} · en ${dfc} días`}
      </Typography>
      <Box sx={{ position: 'relative', display: 'flex', height: 6, borderRadius: 3, overflow: 'hidden', mt: 1 }}>
        <Box sx={{ width: '25%', bgcolor: '#E5484D' }} />
        <Box sx={{ width: '35%', bgcolor: '#E2A336' }} />
        <Box sx={{ width: '40%', bgcolor: '#3BA57A' }} />
      </Box>
      <Box sx={{ position: 'relative', height: 8 }}>
        <Box sx={{ position: 'absolute', left: `calc(${pos}% - 4px)`, top: -1, width: 0, height: 0, borderLeft: '4px solid transparent', borderRight: '4px solid transparent', borderBottom: '6px solid #fff' }} />
      </Box>
      <Box sx={{ display: 'flex', fontSize: 10.5, opacity: 0.8 }}>
        <Box sx={{ width: '25%' }}>0–30</Box>
        <Box sx={{ width: '35%' }}>31–90</Box>
        <Box sx={{ width: '40%' }}>más de 90</Box>
      </Box>
    </Box>
  )
  return (
    <Tooltip title={info} arrow>
      <Box component="span" sx={{ color, fontWeight: d <= 90 ? 500 : 400, cursor: 'help', borderBottom: `1px dotted ${c.fa}` }}>{texto}</Box>
    </Tooltip>
  )
}

export function Vacio({ children }: { children: ReactNode }) {
  return <Box sx={{ py: 5, textAlign: 'center', color: c.mu, fontSize: 13.5 }}>{children}</Box>
}

export function Cantidad({ n }: { n: number }) {
  return <Box component="span" sx={{ color: n > 0 ? c.ok : n < 0 ? c.ba : '#B5B8B5', fontWeight: 500 }}>{n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : '0'}</Box>
}
