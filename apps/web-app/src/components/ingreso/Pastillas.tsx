import { Box } from '@mui/material'
import { flota } from './movimiento'

interface Pos {
  top?: number | string | Record<string, number | string>
  left?: number | string | Record<string, number | string>
  right?: number | string | Record<string, number | string>
  bottom?: number | string | Record<string, number | string>
}

interface Base extends Pos {
  /** Tamaño (ancho) en px; admite valores por breakpoint. */
  tam: number | Record<string, number>
  giro: number
  /** Qué tan lejos se siente: 1 = adelante y nítido, menor = atrás y borroso. */
  plano?: number
  retardo?: number
  duracion?: number
  oculto?: Record<string, string> | string
}

function Flotante({ tam, giro, plano = 1, retardo = 0, duracion = 9, oculto, children, ...pos }: Base & { children: React.ReactNode }) {
  return (
    <Box
      aria-hidden="true"
      sx={{
        position: 'absolute',
        ...pos,
        width: tam,
        display: oculto ?? 'block',
        pointerEvents: 'none',
        opacity: 0.55 + plano * 0.4,
        filter: plano < 0.7 ? `blur(${(1 - plano) * 5}px)` : 'none',
        '--r': `${giro}deg`,
        '--dx': `${(1 - plano) * 18 + 6}px`,
        '--dy': `${-10 - plano * 8}px`,
        '--dr': `${plano > 0.8 ? 7 : -5}deg`,
        animation: `${flota} ${duracion}s ease-in-out ${retardo}s infinite`,
        transform: `rotate(${giro}deg)`,
        '& svg': { display: 'block', width: '100%', height: 'auto', filter: 'drop-shadow(0 14px 18px rgba(0,0,0,.35))' },
      }}
    >
      {children}
    </Box>
  )
}

/** Cápsula bicolor con brillo. */
export function Capsula({ a, b, ...base }: Base & { a: string; b: string }) {
  const id = `cap-${a.slice(1)}${b.slice(1)}`
  return (
    <Flotante {...base}>
      <svg viewBox="0 0 120 48">
        <defs>
          <clipPath id={id}><rect width="120" height="48" rx="24" /></clipPath>
          <linearGradient id={`${id}-a`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={a} /><stop offset="1" stopColor={a} stopOpacity=".72" /></linearGradient>
          <linearGradient id={`${id}-b`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={b} /><stop offset="1" stopColor={b} stopOpacity=".8" /></linearGradient>
        </defs>
        <g clipPath={`url(#${id})`}>
          <rect width="62" height="48" fill={`url(#${id}-a)`} />
          <rect x="60" width="60" height="48" fill={`url(#${id}-b)`} />
          <rect x="59" width="3" height="48" fill="rgba(0,0,0,.12)" />
        </g>
        <rect x="9" y="6" width="40" height="7" rx="3.5" fill="rgba(255,255,255,.55)" />
        <rect x="70" y="6" width="26" height="5" rx="2.5" fill="rgba(255,255,255,.7)" />
      </svg>
    </Flotante>
  )
}

/** Tableta redonda con ranura. */
export function Tableta({ c, ...base }: Base & { c: string }) {
  const id = `tab-${c.slice(1)}`
  return (
    <Flotante {...base}>
      <svg viewBox="0 0 64 64">
        <defs>
          <radialGradient id={id} cx=".35" cy=".3" r=".85"><stop offset="0" stopColor="#fff" /><stop offset=".55" stopColor={c} /><stop offset="1" stopColor={c} stopOpacity=".7" /></radialGradient>
        </defs>
        <circle cx="32" cy="32" r="30" fill={`url(#${id})`} />
        <path d="M10 32h44" stroke="rgba(0,0,0,.18)" strokeWidth="3" strokeLinecap="round" />
        <path d="M16 18a20 20 0 0 1 14-9" stroke="rgba(255,255,255,.8)" strokeWidth="3.5" strokeLinecap="round" fill="none" />
      </svg>
    </Flotante>
  )
}

/** Cruz farmacéutica. */
export function Cruz({ c, ...base }: Base & { c: string }) {
  return (
    <Flotante {...base}>
      <svg viewBox="0 0 48 48">
        <rect x="16" y="3" width="16" height="42" rx="6" fill={c} />
        <rect x="3" y="16" width="42" height="16" rx="6" fill={c} />
        <rect x="19" y="7" width="4" height="14" rx="2" fill="rgba(255,255,255,.45)" />
      </svg>
    </Flotante>
  )
}
