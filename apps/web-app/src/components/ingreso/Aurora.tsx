import { Box, keyframes } from '@mui/material'
import RadarPuntos from './RadarPuntos'

// Se mueve solo con transform: el navegador no vuelve a pintar las luces en cada cuadro.
const deriva = keyframes`
  from { transform: translate3d(0, 0, 0) scale(1) }
  to   { transform: translate3d(26px, -18px, 0) scale(1.08) }
`

/** Luces: centro (x, y), radio, color, opacidad y segundos de un vaivén. */
const LUCES = [
  { x: '10%', y: '11%', r: 260, c: '#85CED1', o: 0.75, s: 11 },
  { x: '96%', y: '27%', r: 250, c: '#2FA36B', o: 0.7, s: 14 },
  { x: '25%', y: '76%', r: 280, c: '#3B8389', o: 0.85, s: 17 },
  { x: '98%', y: '98%', r: 220, c: '#85CED1', o: 0.45, s: 13 },
]

/** Fondo «aurora de cristal» del ingreso y la bienvenida en el celular: luces suaves y una trama de puntos recorrida por un radar. */
export default function Aurora({ centro = '.lg-logo', textos = '.lg-h1, .lg-tag' }: { centro?: string; textos?: string }) {
  return (
    <Box aria-hidden="true" sx={{ display: { md: 'none' }, position: 'fixed', inset: 0, overflow: 'hidden', pointerEvents: 'none' }}>
      {LUCES.map((l) => (
        <Box
          key={l.x + l.y}
          sx={{
            position: 'absolute', left: `calc(${l.x} - ${l.r}px)`, top: `calc(${l.y} - ${l.r}px)`, width: l.r * 2, height: l.r * 2,
            borderRadius: '50%', background: `radial-gradient(circle, ${l.c} 0, transparent 68%)`, opacity: l.o,
            animation: `${deriva} ${l.s}s ease-in-out infinite alternate`,
          }}
        />
      ))}
      <RadarPuntos centro={centro} textos={textos} />
    </Box>
  )
}
