import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Alert, Box, Button, Checkbox, CircularProgress, Chip, Collapse, Divider, FormControlLabel,
  IconButton, InputAdornment, Stack, TextField, Typography,
} from '@mui/material'
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded'
import LockOutlined from '@mui/icons-material/LockOutlined'
import PersonOutlineRounded from '@mui/icons-material/PersonOutlineRounded'
import VisibilityOffOutlined from '@mui/icons-material/VisibilityOffOutlined'
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined'
import { Marca } from '../components/iconos'
import { useAuth } from '../auth/AuthContext'
import { rutaInicial } from '../layout/nav'
import { ApiError } from '../api/types'
import { Capsula, Cruz, Tableta } from '../components/ingreso/Pastillas'
import PalabraRotante from '../components/ingreso/PalabraRotante'
import EscenaEscaner from '../components/ingreso/EscenaEscaner'
import CintaDatos from '../components/ingreso/CintaDatos'
import { brillo, pulso, sacudir, sinMovimiento, subir } from '../components/ingreso/movimiento'

const ROLES = [
  { rol: 'Auxiliar', usuario: 'apineda' },
  { rol: 'Regente', usuario: 'cfonseca' },
  { rol: 'Administrador', usuario: 'arueda' },
]

const entra = (retardo: number) => ({ animation: `${subir} .7s cubic-bezier(.2,.8,.2,1) ${retardo}s both` })

const campo = {
  '& .MuiOutlinedInput-root': {
    borderRadius: '14px',
    background: '#F5F9F8',
    transition: 'box-shadow .2s, background .2s',
    '& fieldset': { borderColor: '#DCE7E4' },
    '&:hover fieldset': { borderColor: '#B7CDC7' },
    '&.Mui-focused': { background: '#fff', boxShadow: '0 0 0 4px rgba(30,156,122,.16)' },
    '&.Mui-focused fieldset': { borderColor: '#1E9C7A', borderWidth: 1.5 },
  },
  '& .MuiInputBase-input': { py: 1.9, fontSize: 16 },
}

export default function Ingreso() {
  const { ingresar } = useAuth()
  const nav = useNavigate()
  const [usuario, setUsuario] = useState('')
  const [password, setPassword] = useState('')
  const [recordar, setRecordar] = useState(false)
  const [verClave, setVerClave] = useState(false)
  const [mayus, setMayus] = useState(false)
  const [error, setError] = useState('')
  const [sacude, setSacude] = useState(0)
  const [cargando, setCargando] = useState(false)
  const claveRef = useRef<HTMLInputElement>(null)
  const heroRef = useRef<HTMLElement>(null)

  // Foco de luz que sigue al puntero (solo con mouse).
  useEffect(() => {
    const hero = heroRef.current
    if (!hero || !window.matchMedia('(hover: hover) and (min-width: 900px)').matches) return
    let raf = 0
    const mover = (e: PointerEvent) => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        const r = hero.getBoundingClientRect()
        hero.style.setProperty('--mx', `${e.clientX - r.left}px`)
        hero.style.setProperty('--my', `${e.clientY - r.top}px`)
      })
    }
    window.addEventListener('pointermove', mover)
    return () => {
      window.removeEventListener('pointermove', mover)
      cancelAnimationFrame(raf)
    }
  }, [])

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    if (cargando) return
    setCargando(true)
    setError('')
    try {
      const u = await ingresar(usuario, password, recordar)
      nav(rutaInicial(u.rol), { replace: true })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo ingresar.')
      setSacude((n) => n + 1)
    } finally {
      setCargando(false)
    }
  }

  const teclas = (e: KeyboardEvent) => setMayus(e.getModifierState?.('CapsLock') ?? false)
  const esDesktop = typeof window !== 'undefined' && window.matchMedia('(min-width: 900px)').matches

  return (
    <Box
      sx={{
        minHeight: '100dvh',
        display: 'grid',
        gridTemplateColumns: { xs: '1fr', md: 'minmax(0,1.12fr) minmax(440px,1fr)' },
        gridTemplateRows: { xs: 'auto 1fr', md: '1fr' },
        background: { xs: '#EEF5F3', md: '#F4F8F7' },
        fontFamily: 'inherit',
        ...sinMovimiento,
      }}
    >
      {/* ───────── HERO ───────── */}
      <Box
        component="section"
        ref={heroRef}
        sx={{
          position: 'relative', overflow: 'hidden', color: '#fff',
          background: 'linear-gradient(155deg, #11404A 0%, #0B252C 55%, #081A1F 100%)',
          px: { xs: 2.75, md: 7 }, pt: { xs: 'max(22px, env(safe-area-inset-top))', md: 5 }, pb: { xs: 8, md: 5 },
          display: 'flex', flexDirection: 'column', gap: { xs: 2.5, md: 0 },
          justifyContent: 'space-between',
          '--mx': '30%', '--my': '30%',
        }}
      >
        {/* Aurora */}
        <Box aria-hidden="true" sx={{ position: 'absolute', width: 520, height: 520, top: -190, left: -150, borderRadius: '50%', background: 'radial-gradient(circle, rgba(36,214,160,.38), transparent 66%)', filter: 'blur(10px)' }} />
        <Box aria-hidden="true" sx={{ position: 'absolute', width: 520, height: 520, bottom: -240, right: -170, borderRadius: '50%', background: 'radial-gradient(circle, rgba(58,130,220,.34), transparent 66%)', filter: 'blur(10px)' }} />
        {/* Cuadrícula de puntos */}
        <Box aria-hidden="true" sx={{ position: 'absolute', inset: 0, backgroundImage: 'radial-gradient(rgba(255,255,255,.16) 1px, transparent 1.3px)', backgroundSize: '26px 26px', maskImage: 'radial-gradient(ellipse at 30% 30%, #000, transparent 75%)', WebkitMaskImage: 'radial-gradient(ellipse at 30% 30%, #000, transparent 75%)' }} />
        {/* Foco de luz del puntero */}
        <Box aria-hidden="true" sx={{ display: { xs: 'none', md: 'block' }, position: 'absolute', inset: 0, background: 'radial-gradient(380px circle at var(--mx) var(--my), rgba(61,235,176,.16), transparent 70%)', transition: 'background .15s' }} />

        {/* Pastillas flotantes */}
        <Capsula a="#2FE0A8" b="#E8FFF7" tam={{ xs: 70, md: 128 }} giro={-28} plano={1} top={{ xs: 14, md: 84 }} right={{ xs: 6, md: '9%' }} duracion={9} />
        <Capsula a="#5AA2FF" b="#EAF3FF" tam={{ xs: 40, md: 78 }} giro={32} plano={0.55} top={{ xs: 70, md: '38%' }} right={{ xs: 84, md: '3%' }} retardo={1.2} duracion={11} />
        <Tableta c="#FFC25A" tam={{ xs: 40, md: 66 }} giro={-12} plano={0.7} bottom={{ xs: 92, md: 150 }} right={{ xs: 14, md: '16%' }} retardo={0.6} duracion={10} oculto={{ xs: 'none', md: 'block' }} />
        <Cruz c="#3DEBB0" tam={{ xs: 26, md: 40 }} giro={14} plano={0.5} top={{ xs: 20, md: '26%' }} left={{ xs: '62%', md: '44%' }} retardo={2} duracion={12} oculto={{ xs: 'none', md: 'block' }} />
        <Capsula a="#FFC25A" b="#FFF1D6" tam={56} giro={50} plano={0.45} bottom={60} left="46%" retardo={1.6} duracion={13} oculto={{ xs: 'none', md: 'block' }} />

        {/* Marca */}
        <Stack direction="row" spacing={1.4} sx={{ alignItems: 'center', position: 'relative', ...entra(0) }}>
          <Marca size={40} />
          <Typography sx={{ fontSize: 20, fontWeight: 700, letterSpacing: '-.03em' }}>FarmaControl</Typography>
        </Stack>

        {/* Mensaje */}
        <Box sx={{ position: 'relative', maxWidth: 560 }}>
          <Box
            sx={{
              ...entra(0.08),
              display: 'inline-flex', alignItems: 'center', gap: 1, mb: 2.2,
              px: 1.6, py: 0.7, borderRadius: 999,
              background: 'rgba(255,255,255,.08)', border: '1px solid rgba(255,255,255,.16)',
              fontSize: 11.5, fontWeight: 600, letterSpacing: '.08em', textTransform: 'uppercase', color: '#CFE8E3',
            }}
          >
            <Box component="i" aria-hidden="true" sx={{ width: 8, height: 8, borderRadius: '50%', background: '#3DEBB0', animation: `${pulso} 2s infinite` }} />
            Inventario por lote y vencimiento
          </Box>
          <Typography
            component="h1"
            sx={{ ...entra(0.16), color: '#fff', fontSize: { xs: 36, md: 56 }, lineHeight: 1.04, fontWeight: 800, letterSpacing: '-.045em', textWrap: 'balance' }}
          >
            Cada caja con su lote.
            <Box component="span" sx={{ display: 'block' }}>
              Cada lote{' '}
              <PalabraRotante palabras={['a tiempo.', 'trazable.', 'vigilado.', 'al día.']} />
            </Box>
          </Typography>
          <Typography sx={{ ...entra(0.26), mt: 2, position: 'relative', zIndex: 1, fontSize: { xs: 15, md: 17 }, lineHeight: 1.55, color: '#B7CFD2', maxWidth: 480 }}>
            Lee el código de la caja y FarmaControl decide qué sale primero, avisa lo que está por vencer y separa lo que ya no se puede dispensar.
          </Typography>
        </Box>

        <Box sx={{ position: 'relative', ...entra(0.36) }}>
          <CintaDatos />
          <EscenaEscaner />
        </Box>
      </Box>

      {/* ───────── FORMULARIO ───────── */}
      <Box
        component="section"
        sx={{
          display: 'grid', placeItems: { xs: 'start center', md: 'center' },
          px: { xs: 2, md: 6 }, py: { xs: 0, md: 6 },
          mt: { xs: '-44px', md: 0 }, position: 'relative', zIndex: 1,
        }}
      >
        <Box
          key={sacude}
          component="form"
          onSubmit={enviar}
          noValidate
          sx={{
            width: '100%', maxWidth: 440,
            background: '#fff', borderRadius: { xs: '26px', md: '28px' },
            p: { xs: 2.75, md: 4.25 },
            boxShadow: '0 30px 60px -28px rgba(11,37,44,.35), 0 0 0 1px rgba(11,37,44,.05)',
            mb: { xs: 3, md: 0 },
            animation: error && sacude ? `${sacudir} .45s ease` : `${subir} .7s cubic-bezier(.2,.8,.2,1) .1s both`,
          }}
        >
          <Box sx={entra(0.2)}>
            <Typography component="h2" sx={{ fontSize: 25, fontWeight: 800, letterSpacing: '-.035em', color: '#0F2A30' }}>
              Ingresa a tu cuenta
            </Typography>
            <Typography sx={{ mt: 0.5, fontSize: 14.5, color: '#5B7377' }}>Verás solo las funciones de tu rol.</Typography>
          </Box>

          <Stack direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: 'wrap', mt: 2, alignItems: 'center', ...entra(0.26) }}>
            <Typography sx={{ fontSize: 12, color: '#7A9094', mr: 0.5 }}>Probar como</Typography>
            {ROLES.map((r) => (
              <Chip
                key={r.usuario}
                label={r.rol}
                size="small"
                clickable
                onClick={() => {
                  setUsuario(r.usuario)
                  setError('')
                  claveRef.current?.focus()
                }}
                sx={{
                  fontWeight: 600, fontSize: 12, background: usuario === r.usuario ? '#1E7A62' : '#EAF3F0',
                  color: usuario === r.usuario ? '#fff' : '#1E5A4A',
                  '&:hover': { background: usuario === r.usuario ? '#176450' : '#DCEBE6' },
                }}
              />
            ))}
          </Stack>

          <Stack spacing={2} sx={{ mt: 2.5 }}>
            <TextField
              label="Usuario"
              value={usuario}
              onChange={(e) => setUsuario(e.target.value)}
              autoComplete="username"
              autoFocus={esDesktop}
              fullWidth
              sx={{ ...campo, ...entra(0.32) }}
              slotProps={{
                htmlInput: { autoCapitalize: 'none', autoCorrect: 'off', spellCheck: false },
                input: { startAdornment: <InputAdornment position="start"><PersonOutlineRounded sx={{ color: '#7A9094' }} /></InputAdornment> },
              }}
            />
            <TextField
              label="Contraseña"
              type={verClave ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={teclas}
              onKeyUp={teclas}
              onBlur={() => setMayus(false)}
              autoComplete="current-password"
              inputRef={claveRef}
              fullWidth
              helperText={mayus ? 'Bloq Mayús está activado' : ' '}
              sx={{ ...campo, ...entra(0.38), '& .MuiFormHelperText-root': { color: '#B8761A', mt: 0.5, ml: 0.5, minHeight: 18 } }}
              slotProps={{
                htmlInput: { autoCapitalize: 'none', autoCorrect: 'off', spellCheck: false },
                input: {
                  startAdornment: <InputAdornment position="start"><LockOutlined sx={{ color: '#7A9094' }} /></InputAdornment>,
                  endAdornment: (
                    <InputAdornment position="end">
                      <IconButton
                        edge="end"
                        aria-label={verClave ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                        aria-pressed={verClave}
                        onClick={() => setVerClave((v) => !v)}
                        onMouseDown={(e) => e.preventDefault()}
                      >
                        {verClave ? <VisibilityOffOutlined /> : <VisibilityOutlined />}
                      </IconButton>
                    </InputAdornment>
                  ),
                },
              }}
            />
          </Stack>

          <Collapse in={!!error}>
            <Alert severity="error" variant="outlined" sx={{ mt: 0.5, mb: 1, borderRadius: '14px', alignItems: 'center' }}>{error}</Alert>
          </Collapse>

          <FormControlLabel
            sx={{ mt: 0.5, mr: 0, alignItems: 'flex-start', ...entra(0.44), '& .MuiCheckbox-root': { pt: 0.4, color: '#9DB4AE', '&.Mui-checked': { color: '#1E7A62' } } }}
            control={<Checkbox checked={recordar} onChange={(e) => setRecordar(e.target.checked)} />}
            label={
              <Box sx={{ pt: 0.5 }}>
                <Typography sx={{ fontSize: 14.5, fontWeight: 500, color: '#0F2A30' }}>Mantener la sesión abierta en este equipo</Typography>
                <Typography sx={{ fontSize: 12.5, color: '#7A9094', lineHeight: 1.4 }}>7 días. Úsalo solo en el celular o computador de la droguería.</Typography>
              </Box>
            }
          />

          <Button
            type="submit"
            variant="contained"
            fullWidth
            disabled={cargando}
            endIcon={cargando ? undefined : <ArrowForwardRounded />}
            sx={{
              ...entra(0.5),
              mt: 2.25, height: 56, borderRadius: '16px', fontSize: 16.5, fontWeight: 700, textTransform: 'none',
              position: 'relative', overflow: 'hidden',
              background: 'linear-gradient(135deg, #23A582 0%, #1E7A62 55%, #176450 100%)',
              boxShadow: '0 16px 30px -14px rgba(30,122,98,.75)',
              transition: 'transform .2s, box-shadow .2s',
              '&:hover': { transform: 'translateY(-2px)', boxShadow: '0 20px 34px -14px rgba(30,122,98,.85)' },
              '&:active': { transform: 'translateY(0) scale(.99)' },
              '&::after': { content: '""', position: 'absolute', top: 0, bottom: 0, width: '36%', background: 'linear-gradient(90deg, transparent, rgba(255,255,255,.35), transparent)', transform: 'translateX(-120%) skewX(-18deg)' },
              '&:hover::after': { animation: `${brillo} .9s ease` },
              '&.Mui-disabled': { color: '#fff', background: 'linear-gradient(135deg, #5DBBA2, #4A9C86)' },
            }}
          >
            {cargando ? <CircularProgress size={24} thickness={5} sx={{ color: '#fff' }} aria-label="Ingresando" /> : 'Ingresar'}
          </Button>

          <Divider sx={{ my: 2.75, fontSize: 12.5, color: '#7A9094', ...entra(0.56) }}>o con tu correo corporativo</Divider>

          <Stack spacing={1.25} sx={entra(0.62)}>
            {[
              { nombre: 'Google', logo: <LogoGoogle /> },
              { nombre: 'Microsoft', logo: <LogoMicrosoft /> },
            ].map((p) => (
              <Button
                key={p.nombre}
                variant="outlined"
                fullWidth
                disabled
                startIcon={p.logo}
                sx={{
                  height: 50, borderRadius: '14px', textTransform: 'none', fontSize: 15, fontWeight: 600,
                  justifyContent: 'center', gap: 0.5, borderColor: '#DCE7E4',
                  '&.Mui-disabled': { color: '#5B7377', borderColor: '#E3ECEA', background: '#FAFCFB' },
                  '&.Mui-disabled .MuiButton-startIcon': { opacity: 0.55 },
                }}
              >
                <Box component="span" sx={{ whiteSpace: 'nowrap' }}>
                  <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>Continuar con </Box>
                  {p.nombre}
                </Box>
                <Chip label="Próximamente" size="small" sx={{ ml: 1, height: 20, fontSize: 10.5, fontWeight: 700, background: '#EAF3F0', color: '#1E5A4A' }} />
              </Button>
            ))}
          </Stack>

          <Typography sx={{ mt: 3, fontSize: 12, color: '#8AA0A3', textAlign: 'center', lineHeight: 1.6 }}>
            Droguería San Rafael · FarmaControl
            <br />
            Demo: la contraseña está en el README.
          </Typography>
        </Box>
      </Box>
    </Box>
  )
}

function LogoGoogle() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.5 17.7 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 7l7.3 5.7c4.3-4 6.8-9.9 6.8-17.2z" />
      <path fill="#FBBC05" d="M10.5 28.7a14.5 14.5 0 0 1 0-9.4l-7.9-6.1a24 24 0 0 0 0 21.6l7.9-6.1z" />
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.3-5.7c-2 1.4-4.6 2.3-8.6 2.3-6.3 0-11.6-4-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z" />
    </svg>
  )
}

function LogoMicrosoft() {
  return (
    <svg width="18" height="18" viewBox="0 0 23 23" aria-hidden="true">
      <path fill="#F25022" d="M1 1h10v10H1z" /><path fill="#7FBA00" d="M12 1h10v10H12z" />
      <path fill="#00A4EF" d="M1 12h10v10H1z" /><path fill="#FFB900" d="M12 12h10v10H12z" />
    </svg>
  )
}
