import { Link as RouterLink } from 'react-router-dom'
import { Box, Button, Typography } from '@mui/material'
import { c } from '../theme'
import { Encabezado, Mono, Panel, Tag } from '../components/ui'

// Patrón fijo que imita un DataMatrix para la vista previa (no es un código real)
const patron = Array.from({ length: 14 * 14 }, (_, i) => {
  const x = i % 14
  const y = Math.floor(i / 14)
  if (x === 0 || y === 13) return true
  if (y === 0) return x % 2 === 0
  if (x === 13) return y % 2 === 1
  return ((x * 7 + y * 13 + x * y) % 5) < 2
})

export default function Stickers() {
  return (
    <>
      <Encabezado
        titulo={<Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 1.25 }}>Stickers GS1 DataMatrix <Tag tono="in">Próximamente</Tag></Box>}
        descripcion="Por ahora FarmaControl trabaja con el código de barras que ya trae cada caja. Esta función se activará en una próxima versión."
      />
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '320px 1fr' }, gap: 2.5, alignItems: 'start' }}>
        <Panel titulo="Vista previa" subtitulo="Ejemplo · 25 × 25 mm">
          <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', p: 2, border: `1px dashed ${c.bd}`, borderRadius: '8px', opacity: 0.8 }}>
            <Box role="img" aria-label="Ejemplo de código DataMatrix" sx={{ display: 'grid', gridTemplateColumns: 'repeat(14, 6px)', gap: 0, flex: 'none' }}>
              {patron.map((on, i) => <Box key={i} sx={{ width: 6, height: 6, bgcolor: on ? c.tx : 'transparent' }} />)}
            </Box>
            <Box>
              <Typography sx={{ fontWeight: 600, fontSize: 13 }}>Analgesil 500</Typography>
              <Mono sx={{ display: 'block', fontSize: 11 }}>(01) 07701234567897</Mono>
              <Mono sx={{ display: 'block', fontSize: 11 }}>(17) 270331</Mono>
              <Mono sx={{ display: 'block', fontSize: 11 }}>(10) L2301</Mono>
            </Box>
          </Box>
          <Typography sx={{ fontSize: 12.5, color: c.mu, mt: 1.5 }}>Un mismo lote siempre dará el mismo código GS1 DataMatrix.</Typography>
        </Panel>
        <Box sx={{ display: 'grid', gap: 2.5 }}>
          <Panel titulo="Qué hará esta función">
            <Box component="ul" sx={{ m: 0, pl: 2.5, display: 'grid', gap: 1, fontSize: 14 }}>
              <li>Imprimir un sticker por caja con producto (01), vencimiento (17) y lote (10).</li>
              <li>Al dispensar, leer el lote de la caja y bloquear la que no toca por FEFO.</li>
              <li>Imprimir copias cuando un sticker se dañe o la caja no traiga código.</li>
            </Box>
          </Panel>
          <Panel titulo="Mientras tanto">
            <Typography sx={{ fontSize: 14 }}>Se escanea el código de barras (EAN) de la caja. Identifica el producto y la app asigna el lote por FEFO.</Typography>
            <Box sx={{ display: 'flex', gap: 1, mt: 2 }}>
              <Button variant="outlined" disabled>Imprimir stickers</Button>
              <Button component={RouterLink} to="/entrada" variant="contained">Registrar entrada</Button>
            </Box>
          </Panel>
        </Box>
      </Box>
    </>
  )
}
