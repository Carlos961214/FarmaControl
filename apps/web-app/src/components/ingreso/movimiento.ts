import { keyframes } from '@mui/material/styles'

/** Animaciones de la pantalla de ingreso. Todas se apagan con «reducir movimiento». */
export const subir = keyframes`
  from { opacity: 0; transform: translate3d(0, 18px, 0) }
  to   { opacity: 1; transform: none }
`
export const flota = keyframes`
  0%, 100% { transform: translate3d(0, 0, 0) rotate(var(--r, 0deg)) }
  50%      { transform: translate3d(var(--dx, 0px), var(--dy, -14px), 0) rotate(calc(var(--r, 0deg) + var(--dr, 6deg))) }
`
export const barrido = keyframes`
  from { top: 7% }
  to   { top: 87% }
`
export const pulso = keyframes`
  0%   { box-shadow: 0 0 0 0 rgba(61, 235, 176, .6) }
  70%  { box-shadow: 0 0 0 10px rgba(61, 235, 176, 0) }
  100% { box-shadow: 0 0 0 0 rgba(61, 235, 176, 0) }
`
export const cinta = keyframes`
  from { transform: translate3d(0, 0, 0) }
  to   { transform: translate3d(-50%, 0, 0) }
`
export const sacudir = keyframes`
  0%, 100% { transform: none }
  18% { transform: translateX(-9px) }
  36% { transform: translateX(8px) }
  54% { transform: translateX(-6px) }
  72% { transform: translateX(4px) }
`
export const brillo = keyframes`
  from { transform: translateX(-120%) skewX(-18deg) }
  to   { transform: translateX(260%) skewX(-18deg) }
`
export const aparecer = keyframes`
  0%, 8%   { opacity: 0; transform: translate3d(14px, 0, 0) scale(.94) }
  18%, 88% { opacity: 1; transform: none }
  100%     { opacity: 0; transform: translate3d(-6px, 0, 0) }
`

export const sinMovimiento = {
  '@media (prefers-reduced-motion: reduce)': {
    '& *, & *::before, & *::after': { animation: 'none !important', transition: 'none !important' },
  },
}
