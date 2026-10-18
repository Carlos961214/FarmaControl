import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Alert, Box, Button, TextField, Typography } from '@mui/material'
import { c } from '../theme'
import { Logo, MarcaIcono } from '../components/ui'
import { useAuth } from '../auth/AuthContext'
import { rutaInicial } from '../layout/nav'
import { ApiError } from '../api/types'

const puntos = [
  ['Código de barras', 'reconoce el producto al instante'],
  ['FEFO obligatorio', 'sale primero lo que vence antes'],
  ['Cuarentena a 30 días', 'nada se vence en la farmacia'],
]

export default function Ingreso() {
  const { ingresar } = useAuth()
  const nav = useNavigate()
  const [usuario, setUsuario] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')

  const enviar = (e: FormEvent) => {
    e.preventDefault()
    try {
      const u = ingresar(usuario, password)
      nav(rutaInicial(u.rol), { replace: true })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo ingresar.')
    }
  }

  return (
    <Box sx={{ minHeight: '100vh', display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1.1fr 1fr' }, bgcolor: c.bg }}>
      <Box sx={{ display: { xs: 'none', md: 'flex' }, flexDirection: 'column', justifyContent: 'space-between', p: 6, color: '#fff', background: `linear-gradient(160deg, ${c.brand} 0%, ${c.brand2} 100%)` }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
          <MarcaIcono />
          <Logo claro size={17} />
        </Box>
        <Box sx={{ maxWidth: 480 }}>
          <Typography sx={{ fontSize: 12, letterSpacing: '.12em', color: 'rgba(255,255,255,.6)', mb: 2 }}>INVENTARIO POR LOTE Y VENCIMIENTO</Typography>
          <Typography sx={{ fontSize: 34, fontWeight: 600, letterSpacing: '-0.02em', lineHeight: 1.15 }}>Cada caja con su lote. Cada lote a tiempo.</Typography>
          <Typography sx={{ mt: 2, color: 'rgba(255,255,255,.75)', fontSize: 15 }}>
            Lee el código de la caja y FarmaControl decide qué sale primero, avisa lo que está por vencer y separa lo que ya no se puede dispensar.
          </Typography>
          <Box sx={{ mt: 4, display: 'grid', gap: 1.5 }}>
            {puntos.map(([t, d]) => (
              <Box key={t} sx={{ display: 'flex', gap: 1.5, alignItems: 'baseline' }}>
                <Box sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: '#5FD3A9', flex: 'none', transform: 'translateY(-2px)' }} />
                <Typography sx={{ fontSize: 14 }}><b>{t}</b> <Box component="span" sx={{ color: 'rgba(255,255,255,.65)' }}>{d}</Box></Typography>
              </Box>
            ))}
          </Box>
        </Box>
        <Typography sx={{ fontSize: 12, color: 'rgba(255,255,255,.45)' }}>Droguería San Rafael · FarmaControl</Typography>
      </Box>

      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', p: { xs: 2, sm: 4 } }}>
        <Box component="form" onSubmit={enviar} sx={{ width: '100%', maxWidth: 380, bgcolor: '#fff', border: `1px solid ${c.bd}`, borderRadius: '12px', p: { xs: 3, sm: 4 } }}>
          <Box sx={{ display: { xs: 'flex', md: 'none' }, alignItems: 'center', gap: 1.25, mb: 3 }}>
            <MarcaIcono size={28} />
            <Logo />
          </Box>
          <Typography variant="h1">Ingresa a tu cuenta</Typography>
          <Typography sx={{ color: c.mu, fontSize: 13.5, mt: 0.5, mb: 3 }}>Verás solo las funciones de tu rol.</Typography>
          <Box sx={{ display: 'grid', gap: 2 }}>
            <TextField label="Usuario" value={usuario} onChange={(e) => setUsuario(e.target.value)} autoComplete="username" autoFocus fullWidth size="small" />
            <TextField label="Contraseña" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" helperText="El administrador la restablece" fullWidth size="small" />
            {error && <Alert severity="error" sx={{ py: 0 }}>{error}</Alert>}
            <Button type="submit" variant="contained" size="large" fullWidth disabled={!usuario || !password}>Ingresar</Button>
          </Box>
          <Typography sx={{ mt: 3, fontSize: 12, color: c.mu }}>
            Demo: <b>apineda</b> (auxiliar), <b>cfonseca</b> (regente), <b>arueda</b> (administrador). La contraseña de prueba está en el README.
          </Typography>
        </Box>
      </Box>
    </Box>
  )
}
