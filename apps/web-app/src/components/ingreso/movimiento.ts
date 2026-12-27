import { keyframes } from '@mui/material/styles'

/** Animaciones de la pantalla de ingreso. Todas se apagan con «reducir movimiento». */
export const subir = keyframes`
  from { opacity: 0; transform: translate3d(0, 16px, 0) }
  to   { opacity: 1; transform: none }
`
export const brillo = keyframes`
  from { transform: translateX(-120%) skewX(-18deg) }
  to   { transform: translateX(260%) skewX(-18deg) }
`

export const sinMovimiento = {
  '@media (prefers-reduced-motion: reduce)': {
    '& *, & *::before, & *::after': { animation: 'none !important', transition: 'none !important' },
  },
}

/* ───────── Entrada de la pantalla ───────── */
const CURVA = 'cubic-bezier(.22,1,.36,1)'
export const curvaSuave = CURVA
export const palabra = keyframes`
  from { opacity: 0; transform: translate3d(0, .5em, 0) }
  to   { opacity: 1; transform: none }
`
export const revelar = keyframes`
  from { opacity: 0; transform: translate3d(-18px, 0, 0) }
  to   { opacity: 1; transform: none }
`
export const aparece = keyframes`
  from { opacity: 0; transform: scale(1.05) }
  to   { opacity: 1; transform: none }
`
export const logoA = keyframes`
  from { opacity: 0; transform: translate3d(-14px, -18px, 0) scale(.9) }
  to   { opacity: 1; transform: none }
`
export const logoB = keyframes`
  from { opacity: 0; transform: translate3d(18px, 6px, 0) scale(.85) }
  to   { opacity: 1; transform: none }
`
export const panelAbajo = keyframes`
  from { transform: translate3d(0, 105%, 0) }
  to   { transform: none }
`

/* ───────── Salida: bienvenida tras iniciar sesión ───────── */
export const expandir = keyframes`
  from { transform: scale(0) }
  to   { transform: scale(1) }
`
export const llenar = keyframes`
  from { transform: scaleX(0) }
  to   { transform: scaleX(1) }
`
export const latido = keyframes`
  0%, 100% { transform: scale(1) }
  50%      { transform: scale(1.06) }
`

export const suave = keyframes`
  from { opacity: 0 }
  to   { opacity: 1 }
`
