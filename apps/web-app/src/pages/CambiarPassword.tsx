import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Alert, Box, Button, CircularProgress, IconButton, InputAdornment, Stack, TextField, Typography } from '@mui/material'
import VisibilityOffOutlined from '@mui/icons-material/VisibilityOffOutlined'
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined'
import { useAuth } from '../auth/AuthContext'
import LogoF from '../components/ingreso/LogoF'
import { ApiError } from '../api/types'

/** Primer ingreso (o contraseña restablecida): hay que poner una propia antes de usar la app. */
export default function CambiarPassword() {
  const { usuario, cambiarPassword, salir } = useAuth()
  const nav = useNavigate()
  const [actual, setActual] = useState('')
  const [nueva, setNueva] = useState('')
  const [repetida, setRepetida] = useState('')
  const [ver, setVer] = useState(false)
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)

  const corta = nueva.length > 0 && nueva.length < 8
  const igual = nueva.length > 0 && nueva === actual
  const distinta = repetida.length > 0 && repetida !== nueva
  const listo = !!actual && nueva.length >= 8 && !igual && nueva === repetida

  const guardar = async (e: FormEvent) => {
    e.preventDefault()
    if (!listo || guardando) return
    setGuardando(true)
    setError('')
    try {
      await cambiarPassword(actual, nueva)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo cambiar. Intenta de nuevo.')
      setGuardando(false)
    }
  }

  const campo = (label: string, valor: string, poner: (v: string) => void, autoComplete: string, fallo: string) => (
    <TextField
      label={label}
      type={ver ? 'text' : 'password'}
      value={valor}
      onChange={(e) => poner(e.target.value)}
      autoComplete={autoComplete}
      error={!!fallo}
      helperText={fallo || undefined}
      fullWidth
      slotProps={{
        htmlInput: { autoCapitalize: 'none', autoCorrect: 'off', spellCheck: false },
        input: {
          endAdornment: (
            <InputAdornment position="end">
              <IconButton aria-label={ver ? 'Ocultar contraseñas' : 'Mostrar contraseñas'} aria-pressed={ver} onClick={() => setVer((v) => !v)} edge="end">
                {ver ? <VisibilityOutlined /> : <VisibilityOffOutlined />}
              </IconButton>
            </InputAdornment>
          ),
        },
      }}
    />
  )

  return (
    <Box component="main" sx={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', bgcolor: 'background.default', px: 2.5, py: 'max(24px, env(safe-area-inset-top))' }}>
      <Box component="form" onSubmit={guardar} noValidate sx={{ width: '100%', maxWidth: 400 }}>
        <Box sx={{ width: 56, height: 56 }}><LogoF id="lf-cp" /></Box>
        <Typography component="h1" sx={{ mt: 2, fontFamily: 'Outfit, sans-serif', fontSize: 28, fontWeight: 700, letterSpacing: '-.02em', lineHeight: 1.15 }}>
          Crea tu contraseña
        </Typography>
        <Typography sx={{ mt: 1, color: 'text.secondary', fontSize: 15, lineHeight: 1.5 }}>
          {usuario?.nombre.split(' ')[0]}, la que tienes es temporal. Pon una que solo sepas tú.
        </Typography>
        <Stack spacing={1.75} sx={{ mt: 3 }}>
          <input type="text" name="username" autoComplete="username" value={usuario?.usuario ?? ''} readOnly hidden />
          {campo('Contraseña temporal', actual, setActual, 'current-password', '')}
          {campo('Contraseña nueva', nueva, setNueva, 'new-password', corta ? 'Mínimo 8 caracteres' : igual ? 'Debe ser distinta de la temporal' : '')}
          {campo('Repite la nueva', repetida, setRepetida, 'new-password', distinta ? 'No coincide' : '')}
        </Stack>
        {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
        <Button type="submit" variant="contained" size="large" fullWidth disabled={!listo || guardando} sx={{ mt: 3, height: 52 }}>
          {guardando ? <CircularProgress size={22} aria-label="Guardando" /> : 'Guardar y entrar'}
        </Button>
        <Button fullWidth sx={{ mt: 1, height: 48 }} onClick={() => { salir(); nav('/ingreso') }}>
          Cerrar sesión
        </Button>
      </Box>
    </Box>
  )
}
