import { Box } from '@mui/material'
import { cinta } from './movimiento'

const DATOS = [
  ['#3DEBB0', 'Lote A118 leído'],
  ['#FFC25A', 'Vence en 51 días'],
  ['#7FC3FF', 'FEFO: sale primero'],
  ['#3DEBB0', 'Código de barras'],
  ['#FF8F7A', 'Cuarentena a 30 días'],
  ['#7FC3FF', 'Temperatura en rango'],
]

/** Cinta de datos que corre sin parar; en el celular reemplaza a la escena del escáner. */
export default function CintaDatos() {
  const fila = (copia: boolean) => (
    <Box component="ul" aria-hidden={copia} sx={{ display: 'flex', flex: 'none', gap: 1, m: 0, p: 0, pr: 1, listStyle: 'none' }}>
      {DATOS.map(([color, texto]) => (
        <Box
          key={texto}
          component="li"
          sx={{
            display: 'inline-flex', alignItems: 'center', gap: 0.9, whiteSpace: 'nowrap',
            px: 1.5, py: 0.8, borderRadius: 999,
            background: 'rgba(255,255,255,.09)', border: '1px solid rgba(255,255,255,.15)',
            fontSize: 12.5, fontWeight: 500, color: '#E6F2F2',
          }}
        >
          <Box component="i" sx={{ width: 7, height: 7, borderRadius: '50%', background: color, boxShadow: `0 0 10px ${color}` }} />
          {texto}
        </Box>
      ))}
    </Box>
  )
  return (
    <Box
      sx={{
        display: { xs: 'block', md: 'none' },
        mx: -2.75, overflow: 'hidden',
        WebkitMaskImage: 'linear-gradient(90deg, transparent, #000 8%, #000 92%, transparent)',
        maskImage: 'linear-gradient(90deg, transparent, #000 8%, #000 92%, transparent)',
      }}
    >
      <Box sx={{ display: 'flex', width: 'max-content', animation: `${cinta} 26s linear infinite` }}>
        {fila(false)}
        {fila(true)}
      </Box>
    </Box>
  )
}
