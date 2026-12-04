import { Box, Stack, Typography } from '@mui/material'
import CheckCircleRounded from '@mui/icons-material/CheckCircleRounded'
import HourglassBottomRounded from '@mui/icons-material/HourglassBottomRounded'
import SwapVertRounded from '@mui/icons-material/SwapVertRounded'
import { aparecer, barrido, flota } from './movimiento'

const BARRAS = [3, 1, 2, 1, 4, 1, 1, 3, 2, 1, 3, 1, 2, 4, 1, 2, 1, 3, 1, 1, 2, 3, 1, 2]

function CodigoBarras() {
  let x = 0
  return (
    <svg width="132" height="30" viewBox="0 0 132 30" aria-hidden="true">
      {BARRAS.map((w, i) => {
        const r = <rect key={i} x={x} y="0" width={w} height="30" fill="#0F2A30" />
        x += w + (i % 2 ? 3 : 2)
        return i % 2 === 0 ? r : null
      })}
    </svg>
  )
}

/** Resultado de la lectura: aparece, se queda y se va en cada barrido del láser. */
function Resultado({ icono, texto, detalle, tono, retardo }: { icono: React.ReactNode; texto: string; detalle: string; tono: string; retardo: number }) {
  return (
    <Box
      sx={{
        display: 'flex', alignItems: 'center', gap: 1.25,
        pl: 1, pr: 1.75, py: 0.9,
        borderRadius: 3,
        background: 'rgba(255,255,255,.09)',
        border: '1px solid rgba(255,255,255,.16)',
        backdropFilter: 'blur(12px)',
        boxShadow: '0 14px 30px -16px rgba(0,0,0,.6)',
        animation: `${aparecer} 6.8s ease-in-out ${retardo}s infinite both`,
      }}
    >
      <Box sx={{ width: 34, height: 34, borderRadius: 2, display: 'grid', placeItems: 'center', color: '#fff', background: tono, flex: 'none' }}>{icono}</Box>
      <Box sx={{ minWidth: 0 }}>
        <Typography sx={{ fontSize: 13.5, fontWeight: 650, color: '#fff', lineHeight: 1.25 }}>{texto}</Typography>
        <Typography sx={{ fontSize: 11.5, color: '#B7CFD2', lineHeight: 1.3 }}>{detalle}</Typography>
      </Box>
    </Box>
  )
}

/** Una caja de medicamento que un láser va leyendo; al terminar muestran sus datos. */
export default function EscenaEscaner() {
  return (
    <Stack
      aria-hidden="true"
      direction="row"
      sx={{ display: { xs: 'none', md: 'flex' }, alignItems: 'center', gap: 2.5, maxWidth: 520, userSelect: 'none' }}
    >
      <Box
        sx={{
          position: 'relative', flex: 'none', width: 236, height: 168,
          '--r': '-3deg', '--dx': '0px', '--dy': '-8px', '--dr': '2deg',
          animation: `${flota} 8s ease-in-out infinite`,
          transform: 'rotate(-3deg)',
        }}
      >
        {/* La caja */}
        <Box
          sx={{
            position: 'absolute', inset: 0, borderRadius: '18px', overflow: 'hidden',
            display: 'flex',
            background: 'linear-gradient(160deg, #FFFFFF 0%, #E3F1EC 100%)',
            boxShadow: '0 30px 50px -22px rgba(0,0,0,.7), inset 0 0 0 1px rgba(255,255,255,.8)',
          }}
        >
          <Box sx={{ width: 62, flex: 'none', display: 'grid', placeItems: 'center', background: 'linear-gradient(180deg, #25C79B, #0F7A5E)' }}>
            <svg width="30" height="30" viewBox="0 0 48 48"><rect x="16" y="3" width="16" height="42" rx="5" fill="#fff" /><rect x="3" y="16" width="42" height="16" rx="5" fill="#fff" /></svg>
          </Box>
          <Box sx={{ flex: 1, p: 1.75, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', minWidth: 0 }}>
            <Box>
              <Typography sx={{ fontSize: 17, fontWeight: 800, color: '#0F2A30', letterSpacing: '-.03em', lineHeight: 1.1 }}>Amoxidal 500</Typography>
              <Typography sx={{ fontSize: 10.5, color: '#4B6A6E', mt: 0.4 }}>Amoxicilina 500 mg · Caja x12</Typography>
            </Box>
            <CodigoBarras />
            <Typography sx={{ fontFamily: "'Geist Mono', monospace", fontSize: 10.5, color: '#0F2A30', letterSpacing: '.02em' }}>
              LOTE A118 · VENCE 01/2027
            </Typography>
          </Box>
        </Box>
        {/* Láser */}
        <Box
          sx={{
            position: 'absolute', left: -10, right: -10, height: 3, borderRadius: 2,
            background: 'linear-gradient(90deg, transparent, #3DEBB0 12%, #9CFFE0 50%, #3DEBB0 88%, transparent)',
            boxShadow: '0 0 16px 5px rgba(61,235,176,.65)',
            animation: `${barrido} 3.4s ease-in-out infinite alternate`,
          }}
        />
        {/* Esquinas del visor */}
        {[{ top: -10, left: -10, b: '3px 0 0 3px', r: '10px 0 0 0' }, { top: -10, right: -10, b: '3px 3px 0 0', r: '0 10px 0 0' }, { bottom: -10, left: -10, b: '0 0 3px 3px', r: '0 0 0 10px' }, { bottom: -10, right: -10, b: '0 3px 3px 0', r: '0 0 10px 0' }].map(({ b, r, ...pos }, k) => (
          <Box key={k} sx={{ position: 'absolute', width: 22, height: 22, ...pos, border: '0 solid #6BF2C2', borderWidth: b, borderRadius: r }} />
        ))}
      </Box>

      <Stack spacing={1.25} sx={{ flex: 1, minWidth: 0 }}>
        <Resultado icono={<CheckCircleRounded sx={{ fontSize: 20 }} />} texto="Lote A118" detalle="Leído en 0,6 s" tono="linear-gradient(135deg,#22B48B,#0F7A5E)" retardo={0} />
        <Resultado icono={<HourglassBottomRounded sx={{ fontSize: 19 }} />} texto="Vence en 51 días" detalle="24 de enero de 2027" tono="linear-gradient(135deg,#E9A93A,#B8761A)" retardo={0.45} />
        <Resultado icono={<SwapVertRounded sx={{ fontSize: 21 }} />} texto="FEFO: sale primero" detalle="Antes que el lote B207" tono="linear-gradient(135deg,#4C8FE0,#2A5DA8)" retardo={0.9} />
      </Stack>
    </Stack>
  )
}
