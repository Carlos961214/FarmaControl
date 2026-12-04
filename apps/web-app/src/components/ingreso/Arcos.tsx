import { Box } from '@mui/material'
import { dibujar, respira } from './movimiento'

/** Arcos luminosos del fondo del héroe (esquina superior, centro derecho e inferior). */
export default function Arcos() {
  const brillar = (s: number, r = 0) => ({ animation: `${respira} ${s}s ease-in-out ${r}s infinite` })
  return (
    <Box aria-hidden="true" sx={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
      <Box sx={{ position: 'absolute', inset: 0, background: 'radial-gradient(900px 520px at 8% 0%, rgba(20,170,130,.38), transparent 62%), radial-gradient(700px 480px at 70% 108%, rgba(20,170,130,.34), transparent 64%)' }} />
      <Box component="svg" width="100%" height="100%" viewBox="0 0 1000 800" preserveAspectRatio="xMidYMid slice" sx={{ position: 'absolute', inset: 0, '& path': { strokeDasharray: 1, animation: `${dibujar} 2.2s cubic-bezier(.22,1,.36,1) .25s both` } }}>
        <defs>
          <linearGradient id="ar-a" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0" stopColor="#3DEBB0" stopOpacity="0" />
            <stop offset=".55" stopColor="#3DEBB0" stopOpacity=".95" />
            <stop offset="1" stopColor="#B8FFE9" stopOpacity="0" />
          </linearGradient>
          <filter id="ar-g"><feGaussianBlur stdDeviation="5" /></filter>
        </defs>
        {/* esquina superior izquierda */}
        <g style={brillar(7)} fill="none">
          <path pathLength={1} d="M-40 330 C 20 120, 190 0, 400 -30" stroke="url(#ar-a)" strokeWidth="9" filter="url(#ar-g)" />
          <path pathLength={1} d="M-40 330 C 20 120, 190 0, 400 -30" stroke="url(#ar-a)" strokeWidth="2.2" />
          <path pathLength={1} d="M-20 520 C 40 250, 230 70, 520 20" stroke="#2BCB9C" strokeOpacity=".22" strokeWidth="1.5" />
        </g>
        {/* arco grande hacia la derecha */}
        <g style={brillar(9, 1.2)} fill="none">
          <path pathLength={1} d="M240 800 C 330 500, 640 330, 1060 330" stroke="url(#ar-a)" strokeWidth="10" filter="url(#ar-g)" />
          <path pathLength={1} d="M240 800 C 330 500, 640 330, 1060 330" stroke="url(#ar-a)" strokeWidth="2.4" />
          <path pathLength={1} d="M120 800 C 240 450, 610 230, 1060 190" stroke="#2BCB9C" strokeOpacity=".2" strokeWidth="1.5" />
          <path pathLength={1} d="M560 800 C 640 640, 800 560, 1060 540" stroke="#2BCB9C" strokeOpacity=".25" strokeWidth="1.5" />
        </g>
      </Box>
    </Box>
  )
}
