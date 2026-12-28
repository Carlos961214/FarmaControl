import { Box, Typography } from '@mui/material'
import LogoF from './LogoF'
import { curvaSuave, expandir, suave, latido, llenar, logoA, logoB, palabra, sinMovimiento } from './movimiento'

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
          background: '#1B343A',
          willChange: 'transform', animation: `${expandir} .5s cubic-bezier(.4,0,.2,1) both`,
        }}
      />
      {/* Todo lo demás espera a que la onda cubra la pantalla. */}
      <Box sx={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', willChange: 'opacity', animation: `${suave} .3s ease .32s both` }}>
      <Box sx={{ position: 'relative', px: 3 }}>
        <Box className="bv-logo" sx={{ position: 'relative', mx: 'auto', width: { xs: 108, md: 104 }, height: { xs: 108, md: 104 } }}>
          <Box
            sx={{
              width: '100%', height: '100%', animation: `${latido} 1.4s ease-in-out .8s infinite`,
              '& path, & .pix': { transformBox: 'fill-box', transformOrigin: 'center' },
              '& path': { animation: `${logoA} .55s ${curvaSuave} .2s both` },
              '& .pix': { animation: `${logoB} .45s ${curvaSuave} .45s both` },
            }}
          >
            <LogoF id="lf-bv" sinFondo />
          </Box>
        </Box>

        <Typography component="h2" className="bv-texto" sx={{ mt: 3, color: '#fff', fontSize: { xs: 34, md: 46 }, fontWeight: 500, letterSpacing: '-.02em', lineHeight: 1.15, animation: `${palabra} .55s ${curvaSuave} .55s both` }}>
          Bienvenido, {primero}
        </Typography>
        <Typography className="bv-texto" sx={{ mt: 2.5, fontSize: 16, color: '#B9CDCF', animation: `${palabra} .55s ${curvaSuave} .7s both` }}>
          Preparando tu inventario…
        </Typography>

        <Box aria-hidden="true" sx={{ mx: 'auto', mt: 3, width: 200, height: 4, borderRadius: 2, background: '#3A5A61', overflow: 'hidden' }}>
          <Box sx={{ height: '100%', borderRadius: 2, transformOrigin: 'left', background: '#85CED1', animation: `${llenar} ${Math.max(ms - 400, 500) / 1000}s ${curvaSuave} .35s both` }} />
        </Box>
      </Box>
      </Box>
    </Box>
  )
}
