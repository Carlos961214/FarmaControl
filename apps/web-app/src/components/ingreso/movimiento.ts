import { keyframes } from '@mui/material/styles'

/** Animaciones de la pantalla de ingreso. Todas se apagan con «reducir movimiento». */
export const subir = keyframes`
  from { opacity: 0; transform: translate3d(0, 16px, 0) }
  to   { opacity: 1; transform: none }
`
export const respira = keyframes`
  0%, 100% { opacity: .55 }
  50%      { opacity: 1 }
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

export const sinMovimiento = {
  '@media (prefers-reduced-motion: reduce)': {
    '& *, & *::before, & *::after': { animation: 'none !important', transition: 'none !important' },
  },
}
