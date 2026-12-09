import type { ReactNode } from 'react'
import { Link as RouterLink, useNavigate } from 'react-router-dom'
import { Box, Container, Divider, IconButton, Link, Stack, Typography } from '@mui/material'
import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded'
import { Marca } from '../../components/iconos'
import { legal } from './datosLegales'

export function Seccion({ n, titulo, children }: { n: number; titulo: string; children: ReactNode }) {
  return (
    <Box component="section" id={`s${n}`} sx={{ mt: 4, scrollMarginTop: 80 }}>
      <Typography component="h2" sx={{ fontSize: { xs: 19, md: 21 }, fontWeight: 700, letterSpacing: '-.02em', color: 'text.primary' }}>
        {n}. {titulo}
      </Typography>
      <Box sx={{ mt: 1.25, display: 'grid', gap: 1.5, '& p, & li': { fontSize: 15.5, lineHeight: 1.7, color: 'text.primary', m: 0 }, '& ul': { m: 0, pl: 3, display: 'grid', gap: 0.75 }, '& b': { color: 'text.primary' } }}>
        {children}
      </Box>
    </Box>
  )
}

interface Props {
  titulo: string
  resumen: string
  secciones: { titulo: string }[]
  children: ReactNode
}

/** Estructura común de los documentos legales: encabezado, índice y pie con el otro documento. */
export default function LegalLayout({ titulo, resumen, secciones, children }: Props) {
  const nav = useNavigate()
  return (
    <Box sx={{ minHeight: '100dvh', bgcolor: 'background.default' }}>
      <Box component="header" sx={{ position: 'sticky', top: 0, zIndex: 5, bgcolor: 'background.paper', backdropFilter: 'blur(10px)', borderBottom: 1, borderColor: 'divider' }}>
        <Container maxWidth="md" sx={{ display: 'flex', alignItems: 'center', gap: 1.5, height: 60 }}>
          <IconButton aria-label="Volver" onClick={() => (window.history.length > 1 ? nav(-1) : nav('/ingreso'))} edge="start">
            <ArrowBackRounded />
          </IconButton>
          <Marca size={30} />
          <Typography sx={{ fontWeight: 700, letterSpacing: '-.02em', color: 'text.primary' }}>FarmaControl</Typography>
        </Container>
      </Box>

      <Container maxWidth="md" sx={{ py: { xs: 3, md: 6 } }}>
        <Box sx={{ bgcolor: 'background.paper', borderRadius: { xs: '20px', md: '28px' }, p: { xs: 2.5, md: 6 }, boxShadow: '0 24px 60px -34px rgba(11,37,44,.35), 0 0 0 1px rgba(11,37,44,.05)' }}>
          <Typography component="h1" sx={{ fontSize: { xs: 28, md: 38 }, fontWeight: 800, letterSpacing: '-.04em', color: 'text.primary', lineHeight: 1.1 }}>
            {titulo}
          </Typography>
          <Typography sx={{ mt: 1, fontSize: 14, color: 'text.secondary' }}>
            Versión {legal.version} · Última actualización: {legal.actualizado}
          </Typography>
          <Typography sx={{ mt: 2, fontSize: 16.5, lineHeight: 1.6, color: 'text.primary' }}>{resumen}</Typography>

          <Box component="nav" aria-label="Contenido" sx={{ mt: 3, p: 2, borderRadius: '16px', bgcolor: 'background.default' }}>
            <Typography sx={{ fontSize: 13, fontWeight: 700, color: 'text.secondary', letterSpacing: '.06em', textTransform: 'uppercase' }}>Contenido</Typography>
            <Box component="ol" sx={{ m: 0, mt: 1, pl: 3, display: 'grid', gap: 0.5, columnCount: { md: 2 } }}>
              {secciones.map((s, i) => (
                <li key={s.titulo}>
                  <Link href={`#s${i + 1}`} underline="hover" sx={{ fontSize: 14.5, color: '#0E8F70' }}>{s.titulo}</Link>
                </li>
              ))}
            </Box>
          </Box>

          {children}

          <Divider sx={{ mt: 5, mb: 2 }} />
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={{ xs: 1, sm: 3 }} sx={{ fontSize: 14 }}>
            <Link component={RouterLink} to="/terminos" underline="hover" sx={{ color: '#0E8F70' }}>Términos y condiciones</Link>
            <Link component={RouterLink} to="/privacidad" underline="hover" sx={{ color: '#0E8F70' }}>Política de privacidad</Link>
            <Link component={RouterLink} to="/ingreso" underline="hover" sx={{ color: '#0E8F70' }}>Ir al inicio de sesión</Link>
          </Stack>
        </Box>
      </Container>
    </Box>
  )
}
