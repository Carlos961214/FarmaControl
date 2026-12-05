import { Box, Typography } from '@mui/material'
import Arcos from './Arcos'
import LogoF from './LogoF'
import { curvaSuave, expandir, suave, halo, latido, llenar, logoA, logoB, palabra, sinMovimiento } from './movimiento'

/** Pantalla de bienvenida: se abre como una onda desde el botón «Ingresar» y deja listo el sistema. */
export default function Bienvenida({ nombre, x, y, ms }: { nombre: string; x: number; y: number; ms: number }) {
  const primero = nombre.trim().split(/\s+/)[0] || 'de nuevo'
  // Diámetro del círculo que crece desde el botón hasta cubrir toda la pantalla.
  const radio = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y))
  return (
    <Box
      role="status"
      aria-live="polite"
      sx={{
        position: 'fixed', inset: 0, zIndex: 1400, overflow: 'hidden', color: '#fff',
        display: 'grid', placeItems: 'center', textAlign: 'center',
        ...sinMovimiento,
      }}
    >
      {/* Solo se anima transform: el navegador lo resuelve en la GPU, sin repintar. */}
      <Box
        aria-hidden="true"
        sx={{
          position: 'absolute', left: x - radio, top: y - radio, width: radio * 2, height: radio * 2, borderRadius: '50%',
          background: 'linear-gradient(150deg, #0B4A47 0%, #052B2D 45%, #031C20 100%)',
          willChange: 'transform', animation: `${expandir} .5s cubic-bezier(.4,0,.2,1) both`,
        }}
      />
      {/* Todo lo demás espera a que la onda cubra la pantalla. */}
      <Box sx={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', willChange: 'opacity', animation: `${suave} .3s ease .32s both` }}>
      <Arcos />
      <Box sx={{ position: 'relative', px: 3 }}>
        <Box sx={{ position: 'relative', mx: 'auto', width: { xs: 88, md: 104 }, height: { xs: 88, md: 104 } }}>
          <Box aria-hidden="true" sx={{ position: 'absolute', top: '50%', left: '50%', width: 180, height: 180, borderRadius: '50%', border: '2px solid rgba(61,235,176,.5)', opacity: 0, animation: `${halo} 1s ${curvaSuave} .3s both` }} />
          <Box
            sx={{
              width: '100%', height: '100%', animation: `${latido} 1.4s ease-in-out .8s infinite`,
              '& path, & .pix': { transformBox: 'fill-box', transformOrigin: 'center' },
              '& path': { animation: `${logoA} .55s ${curvaSuave} .2s both` },
              '& .pix': { animation: `${logoB} .45s ${curvaSuave} .45s both` },
            }}
          >
            <LogoF />
          </Box>
        </Box>

        <Typography sx={{ mt: 3.5, fontSize: { xs: 15, md: 17 }, color: '#9FD9C8', letterSpacing: '.14em', textTransform: 'uppercase', fontWeight: 600, animation: `${palabra} .5s ${curvaSuave} .5s both` }}>
          Bienvenido
        </Typography>
        <Typography component="h2" sx={{ mt: 0.75, color: '#fff', fontSize: { xs: 36, md: 52 }, fontWeight: 800, letterSpacing: '-.04em', lineHeight: 1.1, animation: `${palabra} .55s ${curvaSuave} .6s both` }}>
          {primero}
        </Typography>
        <Typography sx={{ mt: 1.25, fontSize: { xs: 15, md: 17 }, color: '#B7CFD2', animation: `${palabra} .55s ${curvaSuave} .72s both` }}>
          Preparando tu inventario…
        </Typography>

        <Box aria-hidden="true" sx={{ mx: 'auto', mt: 3, width: { xs: 180, md: 240 }, height: 4, borderRadius: 2, background: 'rgba(255,255,255,.14)', overflow: 'hidden' }}>
          <Box sx={{ height: '100%', borderRadius: 2, transformOrigin: 'left', background: 'linear-gradient(90deg, #2CE6B4, #7FC3FF)', boxShadow: '0 0 14px rgba(44,230,180,.8)', animation: `${llenar} ${Math.max(ms - 400, 500) / 1000}s ${curvaSuave} .35s both` }} />
        </Box>
      </Box>
      </Box>
    </Box>
  )
}
