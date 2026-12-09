import { useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Link as RouterLink, useNavigate } from 'react-router-dom'
import {
  Alert, Box, Button, Checkbox, CircularProgress, Chip, Collapse, Divider, FormControlLabel,
  IconButton, InputAdornment, Link, Stack, TextField, Typography,
  ThemeProvider,
} from '@mui/material'
import { theme } from '../theme'
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded'
import LockOutlined from '@mui/icons-material/LockOutlined'
import PersonOutline from '@mui/icons-material/PersonOutlineRounded'
import VisibilityOffOutlined from '@mui/icons-material/VisibilityOffOutlined'
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined'
import { useAuth } from '../auth/AuthContext'
import { rutaInicial } from '../layout/nav'
import { ApiError } from '../api/types'
import LogoF from '../components/ingreso/LogoF'
import Bienvenida from '../components/ingreso/Bienvenida'
import Arcos from '../components/ingreso/Arcos'
import {
  brillo, creceX, creceY, curvaSuave, halo, logoA, logoB, palabra, panelAbajo, panelDerecha, revelar, sinMovimiento, subir,
} from '../components/ingreso/movimiento'

/** Todo el contenido del formulario entra después de que el panel termina de deslizarse. */
const T = 0.75
/** Celulares de poca altura: todo se compacta para que la pantalla de ingreso no necesite desplazarse. */
const CORTO = '@media (max-width: 899.95px) and (max-height: 810px)'
/** Alturas intermedias (p. ej. 850 px): solo se aprietan un poco los espacios. */
const MEDIO = '@media (max-width: 899.95px) and (min-height: 811px) and (max-height: 930px)'
const MUY_CORTO = '@media (max-width: 899.95px) and (max-height: 760px)'

const entra = (retardo: number) => ({ animation: `${subir} .5s ${curvaSuave} ${retardo}s both` })
const entraForm = (retardo: number) => entra(T + retardo * 0.7)

const TITULAR = [
  { t: 'Gestiona' }, { t: 'tu', br: true },
  { t: 'inventario' }, { t: 'farmacéutico', br: true },
  { t: 'en', verde: true }, { t: 'tiempo', verde: true }, { t: 'real', verde: true },
]

const campo = {
  '& .MuiOutlinedInput-root': {
    borderRadius: 999,
    background: '#fff',
    pl: 0.75,
    transition: 'box-shadow .2s',
    '& fieldset': { borderColor: '#DDE6E4' },
    '&:hover fieldset': { borderColor: '#B7CDC7' },
    '&.Mui-focused': { boxShadow: '0 0 0 4px rgba(30,156,122,.16)' },
    '&.Mui-focused fieldset': { borderColor: '#13A07C', borderWidth: 1.5 },
  },
  '& .MuiInputBase-input': {
    py: { xs: 1.75, md: 2 }, pl: 1.5, pr: 1.5, fontSize: 16, borderRadius: 999,
    '&::placeholder': { color: '#6B7F84', opacity: 1 },
    // El autocompletado del navegador pintaba un recuadro azul pegado al texto.
    '&:-webkit-autofill': { WebkitBoxShadow: '0 0 0 100px #fff inset', WebkitTextFillColor: '#0A2A30', caretColor: '#0A2A30', borderRadius: 999 },
  },
}

function IngresoPantalla() {
  const { ingresar } = useAuth()
  const nav = useNavigate()
  const [usuario, setUsuario] = useState('')
  const [password, setPassword] = useState('')
  const [recordar, setRecordar] = useState(false)
  const [verClave, setVerClave] = useState(false)
  const [mayus, setMayus] = useState(false)
  const [error, setError] = useState('')
  const [ayuda, setAyuda] = useState(false)
  const [cargando, setCargando] = useState(false)
  const claveRef = useRef<HTMLInputElement>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const botonRef = useRef<HTMLButtonElement>(null)
  const [entrando, setEntrando] = useState<{ nombre: string; x: number; y: number; ms: number } | null>(null)

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    if (cargando) return
    setCargando(true)
    setError('')
    try {
      const u = await ingresar(usuario, password, recordar)
      const reducir = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      const r = botonRef.current?.getBoundingClientRect()
      const ms = reducir ? 0 : 1500
      if (ms) {
        setEntrando({ nombre: u.nombre, x: r ? r.left + r.width / 2 : window.innerWidth / 2, y: r ? r.top + r.height / 2 : window.innerHeight / 2, ms })
        await new Promise((ok) => setTimeout(ok, ms))
      }
      nav(rutaInicial(u.rol), { replace: true })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo ingresar.')
      if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        formRef.current?.animate(
          [{ transform: 'none' }, { transform: 'translateX(-9px)' }, { transform: 'translateX(8px)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(4px)' }, { transform: 'none' }],
          { duration: 450, easing: 'ease' },
        )
      }
    } finally {
      setCargando(false)
    }
  }

  const teclas = (e: KeyboardEvent) => setMayus(e.getModifierState?.('CapsLock') ?? false)
  const esDesktop = typeof window !== 'undefined' && window.matchMedia('(min-width: 900px)').matches

  return (
    <Box
      className="lg-claro"
      sx={{
        minHeight: { md: '100dvh' },
        height: { xs: '100dvh', md: 'auto' },
        overflowY: { xs: 'auto', md: 'visible' }, // solo se desplaza si la pantalla es diminuta
        display: 'grid',
        gridTemplateColumns: { xs: 'minmax(0,1fr)', md: '55fr 45fr' },
        gridTemplateRows: { xs: 'auto minmax(0, 1fr)', md: '1fr' },
        background: 'linear-gradient(150deg, #0B4A47 0%, #052B2D 45%, #031C20 100%)',
        [MEDIO]: {
          '& .lg-hero': { pt: '24px', pb: '56px' },
          '& .lg-h1': { mt: 2.5 },
          '& .lg-line': { mt: 1.75 },
          '& .lg-lado': { pt: 3 },
          '& .lg-campos': { mt: 2.5 },
          '& .lg-btn': { height: 54, mt: 2 },
          '& .lg-div': { my: 1.5 },
          '& .lg-goo': { height: 50 },
        },
        [CORTO]: {
          '& .lg-hero': { pt: '18px', pb: '52px', gap: 0 },
          '& .lg-h1': { fontSize: 26, mt: 1.75 },
          '& .lg-line': { mt: 1.25 },
          '& .lg-tag': { mt: 1, fontSize: 14 },
          '& .lg-marca': { transform: 'scale(.88)', transformOrigin: 'left center' },
          '& .lg-lado': { pt: 2.5 },
          '& .lg-form h2': { fontSize: 25 },
          '& .lg-campos': { mt: 2 },
          '& .lg-form .MuiInputBase-input': { py: 1.45 },
          '& .lg-btn': { height: 50, mt: 1.5, fontSize: 16 },
          '& .lg-div': { my: 1.25 },
          '& .lg-goo': { height: 46 },
          '& .lg-legal': { mt: 1.5, fontSize: 11.5, lineHeight: 1.5 },
        },
        [MUY_CORTO]: {
          '& .lg-hero': { pt: '12px', pb: '44px' },
          '& .lg-h1': { fontSize: 22, mt: 1.25 },
          '& .lg-line, & .lg-tag': { display: 'none' },
          '& .lg-marca': { transform: 'scale(.78)' },
          '& .lg-lado': { pt: 2.25 },
          '& .lg-form h2': { fontSize: 22 },
          '& .lg-sub': { display: 'none' },
          '& .lg-campos': { mt: 1.5 },
          '& .lg-form .MuiInputBase-input': { py: 1.2 },
          '& .lg-btn': { height: 46, mt: 1 },
          '& .lg-goo': { height: 42 },
        },
        ...sinMovimiento,
      }}
    >
      {/* ───────── HÉROE ───────── */}
      <Box
        component="section"
        className="lg-hero"
        sx={{
          position: 'relative', overflow: 'hidden', color: '#fff',
          display: 'flex', flexDirection: 'column', justifyContent: 'center',
          px: { xs: 3.25, md: '9%' },
          pt: { xs: 'max(34px, env(safe-area-inset-top))', md: 6 },
          pb: { xs: 8.5, md: 6 },
          minHeight: { xs: 0, md: '100dvh' },
        }}
      >
        <Arcos />

        {/* Halo de luz al aparecer el logo */}
        <Box aria-hidden="true" sx={{ position: 'absolute', top: { xs: 62, md: '36%' }, left: { xs: 62, md: 'calc(9% + 42px)' }, width: 260, height: 260, borderRadius: '50%', border: '2px solid rgba(61,235,176,.55)', opacity: 0, willChange: 'transform, opacity', animation: `${halo} 1.1s ${curvaSuave} .15s both`, pointerEvents: 'none' }} />
        <Stack direction="row" className="lg-marca" sx={{ position: 'relative', alignItems: 'center', gap: { xs: 1.75, md: 3 } }}>
          <Box
            sx={{
              flex: 'none', height: { xs: 52, md: 92 }, width: { xs: 52, md: 92 },
              '& path, & .pix': { transformBox: 'fill-box', transformOrigin: 'center' },
              '& path': { animation: `${logoA} .6s ${curvaSuave} .05s both` },
              '& .pix': { animation: `${logoB} .45s ${curvaSuave} .3s both` },
            }}
          >
            <LogoF />
          </Box>
          <Box aria-hidden="true" sx={{ width: '1px', alignSelf: 'stretch', my: { xs: 0.5, md: 1 }, background: 'linear-gradient(transparent, rgba(255,255,255,.4), transparent)', transformOrigin: 'center', animation: `${creceY} .45s ${curvaSuave} .35s both` }} />
          <Typography sx={{ fontSize: { xs: 29, md: 'clamp(38px, 3.9vw, 62px)' }, fontWeight: 700, letterSpacing: '-.04em', lineHeight: 1, animation: `${revelar} .6s ${curvaSuave} .4s both` }}>
            Farma<Box component="span" sx={{ color: '#2CE6B4' }}>Control</Box>
          </Typography>
        </Stack>

        <Typography
          component="h1"
          className="lg-h1"
          sx={{
            position: 'relative', color: '#fff',
            mt: { xs: 3.25, md: 7 }, fontWeight: 600, letterSpacing: '-.035em', lineHeight: 1.08,
            fontSize: { xs: 30, md: 'clamp(32px, 3.45vw, 58px)' }, maxWidth: 680,
          }}
        >
          {TITULAR.map((w, i) => (
            <Box key={w.t + i} component="span" sx={{ display: 'inline', whiteSpace: 'normal' }}>
              <Box
                component="span"
                sx={{
                  display: 'inline-block',
                  color: w.verde ? '#2CE6B4' : 'inherit', fontWeight: w.verde ? 700 : 'inherit',
                  animation: `${palabra} .55s ${curvaSuave} ${0.65 + i * 0.06}s both`,
                }}
              >
                {w.t}
              </Box>{' '}
              {w.br && <Box component="br" sx={{ display: { xs: 'none', md: 'inline' } }} />}
            </Box>
          ))}
        </Typography>

        <Box aria-hidden="true" className="lg-line" sx={{ position: 'relative', width: { xs: 56, md: 76 }, height: 3, borderRadius: 2, transformOrigin: 'left', animation: `${creceX} .45s ${curvaSuave} 1.1s both`, background: '#2CE6B4', mt: { xs: 2.25, md: 3.5 }, boxShadow: '0 0 14px rgba(44,230,180,.7)' }} />
        <Typography className="lg-tag" sx={{ ...entra(1.2), position: 'relative', mt: { xs: 1.75, md: 2.75 }, fontSize: { xs: 15, md: 'clamp(16px, 1.45vw, 22px)' }, color: '#C4D8DA', letterSpacing: '.01em' }}>
          Control. Eficiencia. Tranquilidad.
        </Typography>
      </Box>

      {/* ───────── FORMULARIO ───────── */}
      <Box
        component="section"
        className="lg-lado"
        sx={{
          position: 'relative', overflow: 'hidden',
          mt: { xs: '-34px', md: 0 },
          willChange: 'transform',
          animation: { xs: `${panelAbajo} .7s ${curvaSuave} .4s both`, md: `${panelDerecha} .75s ${curvaSuave} .4s both` },
          borderRadius: { xs: '36px 36px 0 0', md: 0 },
          borderTopLeftRadius: { md: '7.5vw 50%' },
          borderBottomLeftRadius: { md: '7.5vw 50%' },
          background: 'linear-gradient(160deg, #F7FBFA 0%, #FFFFFF 55%, #EEF7F4 100%)',
          display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', placeItems: { xs: 'start center', md: 'center' },
          px: { xs: 2.5, md: 6 }, pt: { xs: 3.5, md: 6 }, pb: { xs: 'calc(46px + env(safe-area-inset-bottom))', md: 6 },
          '&::before': { content: '""', position: 'absolute', top: '-12%', right: '-14%', width: '46%', aspectRatio: '1', borderRadius: '50%', background: 'radial-gradient(circle, rgba(167,235,214,.55), transparent 68%)' },
          '&::after': { content: '""', position: 'absolute', bottom: '-16%', right: '-10%', width: '42%', aspectRatio: '1', borderRadius: '50%', background: 'radial-gradient(circle, rgba(190,228,255,.45), transparent 68%)' },
        }}
      >
        <Box
          component="form"
          className="lg-form"
          ref={formRef}
          onSubmit={enviar}
          noValidate
          sx={{
            position: 'relative', zIndex: 1, width: '100%', maxWidth: 440,
            background: { xs: 'transparent', md: '#fff' },
            borderRadius: '34px',
            p: { xs: 0.5, md: 4.5 },
            boxShadow: { xs: 'none', md: '0 34px 70px -30px rgba(7,59,52,.38), 0 0 0 1px rgba(7,59,52,.04)' },
          }}
        >
          <Typography component="h2" sx={{ ...entraForm(0.16), fontSize: { xs: 30, md: 38 }, fontWeight: 800, letterSpacing: '-.045em', color: '#0A2A30', lineHeight: 1.1 }}>
            Inicia sesión
          </Typography>
          <Typography className="lg-sub" sx={{ ...entraForm(0.2), mt: 1, fontSize: { xs: 15, md: 16.5 }, color: '#566C71' }}>
            Accede a tu cuenta de FarmaControl
          </Typography>

          <Stack className="lg-campos" spacing={{ xs: 1.5, md: 2 }} sx={{ mt: { xs: 3, md: 3.75 } }}>
            <TextField
              placeholder="Usuario o correo electrónico"
              value={usuario}
              onChange={(e) => setUsuario(e.target.value)}
              autoComplete="username"
              autoFocus={esDesktop}
              fullWidth
              sx={{ ...campo, ...entraForm(0.28) }}
              slotProps={{
                htmlInput: { 'aria-label': 'Usuario o correo electrónico', autoCapitalize: 'none', autoCorrect: 'off', spellCheck: false },
                input: { startAdornment: <InputAdornment position="start" sx={{ ml: 1.25 }}><PersonOutline sx={{ color: '#0A2A30' }} /></InputAdornment> },
              }}
            />
            <TextField
              placeholder="Contraseña"
              type={verClave ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={teclas}
              onKeyUp={teclas}
              onBlur={() => setMayus(false)}
              autoComplete="current-password"
              inputRef={claveRef}
              fullWidth
              sx={{ ...campo, ...entraForm(0.34) }}
              slotProps={{
                htmlInput: { 'aria-label': 'Contraseña', autoCapitalize: 'none', autoCorrect: 'off', spellCheck: false },
                input: {
                  startAdornment: <InputAdornment position="start" sx={{ ml: 1.25 }}><LockOutlined sx={{ color: '#0A2A30' }} /></InputAdornment>,
                  endAdornment: (
                    <InputAdornment position="end" sx={{ mr: 0.5 }}>
                      <IconButton
                        aria-label={verClave ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                        aria-pressed={verClave}
                        onClick={() => setVerClave((v) => !v)}
                        onMouseDown={(e) => e.preventDefault()}
                        sx={{ color: '#0A2A30' }}
                      >
                        {verClave ? <VisibilityOutlined /> : <VisibilityOffOutlined />}
                      </IconButton>
                    </InputAdornment>
                  ),
                },
              }}
            />
          </Stack>

          <Collapse in={mayus}>
            <Typography sx={{ mt: 1, ml: 2, fontSize: 13, color: '#B8761A' }}>Bloq Mayús está activado</Typography>
          </Collapse>
          <Collapse in={!!error}>
            <Alert severity="error" variant="outlined" sx={{ mt: 1.5, borderRadius: '18px', alignItems: 'center' }}>{error}</Alert>
          </Collapse>

          <Stack direction="row" sx={{ ...entraForm(0.4), mt: 1.25, alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
            <FormControlLabel
              sx={{ m: 0, '& .MuiCheckbox-root': { p: 0.75, mr: 0.5, color: '#7C8F93', '&.Mui-checked': { color: '#0E8F70' } } }}
              control={<Checkbox checked={recordar} onChange={(e) => setRecordar(e.target.checked)} />}
              label={<Typography sx={{ fontSize: { xs: 13.5, md: 14 }, fontWeight: 500, color: '#0A2A30', whiteSpace: 'nowrap', '@media (max-width: 359.95px)': { whiteSpace: 'normal', fontSize: 12.5, lineHeight: 1.25 } }}>Mantener sesión iniciada</Typography>}
            />
            <Link component="button" type="button" underline="hover" onClick={() => setAyuda((v) => !v)} sx={{ fontSize: { xs: 13, md: 13.5 }, fontWeight: 500, color: '#0E8F70', textAlign: 'right', lineHeight: 1.25 }}>
              ¿Olvidaste tu contraseña?
            </Link>
          </Stack>
          <Collapse in={ayuda}>
            <Alert severity="info" variant="outlined" sx={{ mt: 1, borderRadius: '18px' }}>
              Pídele al administrador que restablezca tu contraseña.
            </Alert>
          </Collapse>
          {recordar && (
            <Typography sx={{ mt: 0.25, ml: 4.25, fontSize: 12, color: '#7A9094', lineHeight: 1.4 }}>
              7 días. Úsalo solo en el celular o computador de la droguería.
            </Typography>
          )}

          <Button
            type="submit"
            className="lg-btn"
            ref={botonRef}
            variant="contained"
            fullWidth
            disabled={cargando}
            endIcon={cargando ? undefined : <ArrowForwardRounded />}
            sx={{
              ...entraForm(0.46),
              mt: 2.5, height: 58, borderRadius: 999, fontSize: 17, fontWeight: 700, textTransform: 'none',
              position: 'relative', overflow: 'hidden',
              background: 'linear-gradient(135deg, #0E8F70 0%, #0A6E5A 60%, #08574A 100%)',
              boxShadow: '0 16px 30px -14px rgba(8,87,74,.8)',
              transition: 'transform .2s, box-shadow .2s',
              '&:hover': { transform: 'translateY(-2px)', boxShadow: '0 20px 34px -14px rgba(8,87,74,.9)' },
              '&:active': { transform: 'scale(.99)' },
              '&::after': { content: '""', position: 'absolute', top: 0, bottom: 0, width: '34%', background: 'linear-gradient(90deg, transparent, rgba(255,255,255,.3), transparent)', transform: 'translateX(-120%) skewX(-18deg)' },
              '&:hover::after': { animation: `${brillo} .9s ease` },
              '&.Mui-disabled': { color: '#fff', background: 'linear-gradient(135deg, #5DBBA2, #4A9C86)' },
            }}
          >
            {cargando ? <CircularProgress size={24} thickness={5} sx={{ color: '#fff' }} aria-label="Ingresando" /> : 'Ingresar'}
          </Button>

          <Divider className="lg-div" sx={{ ...entraForm(0.52), my: 2, fontSize: 13, color: '#566C71' }}>o</Divider>

          <Button
            className="lg-goo"
            variant="outlined"
            fullWidth
            disabled
            startIcon={<LogoGoogle />}
            sx={{
              ...entraForm(0.58),
              height: 54, borderRadius: 999, textTransform: 'none', fontSize: { xs: 14.5, md: 15.5 }, fontWeight: 600, whiteSpace: 'nowrap', px: 1.5,
              borderColor: '#B9C5C7', borderWidth: 1.5,
              '&.Mui-disabled': { color: '#0A2A30', borderColor: '#C9D4D5', borderWidth: 1.5, background: '#fff' },
              '&.Mui-disabled .MuiButton-startIcon': { opacity: 0.8 },
            }}
          >
            Continuar con Google
            <Chip label="Próximamente" size="small" sx={{ ml: 1, height: 20, fontSize: 10.5, fontWeight: 700, background: '#EAF3F0', color: '#1E5A4A' }} />
          </Button>

          <Typography className="lg-legal" sx={{ ...entraForm(0.7), mt: 2.5, fontSize: 12.5, lineHeight: 1.6, color: '#6B7F84', textAlign: 'center' }}>
            Al ingresar aceptas los{' '}
            <Link component={RouterLink} to="/terminos" underline="always" sx={{ color: '#0E8F70', fontWeight: 600 }}>Términos y condiciones</Link>
            {' '}y la{' '}
            <Link component={RouterLink} to="/privacidad" underline="always" sx={{ color: '#0E8F70', fontWeight: 600 }}>Política de privacidad</Link>.
          </Typography>
        </Box>
      </Box>
      {entrando && <Bienvenida {...entrando} />}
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

/** El ingreso mantiene su diseño claro aunque el resto de la app esté en modo oscuro. */
export default function Ingreso() {
  return (
    <ThemeProvider theme={theme}>
      <IngresoPantalla />
    </ThemeProvider>
  )
}
