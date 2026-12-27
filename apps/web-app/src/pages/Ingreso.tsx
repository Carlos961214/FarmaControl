import { useRef, useState, type FormEvent, type KeyboardEvent, memo } from 'react'
import { Link as RouterLink, useNavigate } from 'react-router-dom'
import {
  Alert, Box, Button, Checkbox, CircularProgress, Collapse, FormControlLabel,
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
import Aurora from '../components/ingreso/Aurora'
import {
  brillo, curvaSuave, logoA, logoB, panelAbajo, revelar, sinMovimiento, subir,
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

const campo = {
  '& .MuiOutlinedInput-root': {
    borderRadius: '17px', background: 'rgba(255,255,255,.12)', pl: 0.75, transition: 'box-shadow .2s',
    '& fieldset': { borderColor: 'rgba(255,255,255,.16)' },
    '&:hover fieldset': { borderColor: 'rgba(255,255,255,.3)' },
    '&.Mui-focused': { boxShadow: '0 0 0 4px rgba(133,206,209,.22)' },
    '&.Mui-focused fieldset': { borderColor: '#9FE3E5', borderWidth: 1.5 },
  },
  '& .MuiInputBase-input': {
    py: 1.75, pl: 1.5, pr: 1.5, fontSize: 16, borderRadius: '17px', color: '#fff',
    '&::placeholder': { color: '#C4DEDF', opacity: 1 },
    // El autocompletado del navegador pintaba un recuadro azul pegado al texto.
    '&:-webkit-autofill': { WebkitBoxShadow: '0 0 0 100px #2A4B50 inset', WebkitTextFillColor: '#fff', caretColor: '#fff', borderRadius: '17px' },
  },
}

/** Colores del formulario de vidrio sobre la aurora. */
const c = { icono: '#fff', texto: '#E4F2F2', enlace: '#9FE3E5', suave: '#B5D0D2' }

/** Cabecera: la F, el nombre y el lema. */
const Heroe = memo(function Heroe() {
  return (
    <Box
      component="section"
      className="lg-hero"
      sx={{
        position: 'relative', zIndex: 1, flex: { xs: '1 0 auto', md: 'none' }, color: '#fff', textAlign: 'center',
        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        px: 3, pt: 'max(28px, env(safe-area-inset-top))', pb: 3,
      }}
    >
      <Box
        className="lg-logo"
        sx={{
          width: 108, height: 108, filter: 'drop-shadow(0 10px 22px rgba(0,0,0,.35))',
          '& path, & .pix': { transformBox: 'fill-box', transformOrigin: 'center' },
          '& path': { animation: `${logoA} .6s ${curvaSuave} .05s both` },
          '& .pix': { animation: `${logoB} .45s ${curvaSuave} .3s both` },
        }}
      >
        <LogoF sinFondo />
      </Box>
      <Typography component="h1" className="lg-h1" sx={{ mt: 2, fontFamily: 'Outfit, sans-serif !important', fontSize: '38px !important', fontWeight: '700 !important', letterSpacing: '-.02em', lineHeight: 1.1, color: '#fff !important', animation: `${revelar} .6s ${curvaSuave} .3s both` }}>
        Farma<Box component="span" sx={{ color: '#9FE3E5' }}>Control</Box>
      </Typography>
      <Typography className="lg-tag" sx={{ ...entra(0.45), mt: 1.25, fontSize: 14, letterSpacing: '.14em', textTransform: 'uppercase', color: '#CFE9EA' }}>
        Cada lote a tiempo
      </Typography>
    </Box>
  )
})

/** Amplía el área que responde al dedo sin cambiar cómo se ve el enlace. */
const tocable = { position: 'relative', '&::after': { content: '""', position: 'absolute', inset: '-13px -6px' } }

/** El título se oculta a la vista, pero lo siguen leyendo los lectores de pantalla. */
const soloLectores = { position: 'absolute', width: 1, height: 1, overflow: 'hidden', clipPath: 'inset(50%)', whiteSpace: 'nowrap' }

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
        height: '100dvh',
        overflowY: 'auto', // solo se desplaza si la pantalla es diminuta
        overflowX: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: { md: 'safe center' },
        background: '#0C2226',
        [MEDIO]: {
          '& .lg-hero': { pt: '20px', pb: '16px' },
          '& .lg-btn': { height: 54, mt: 1.75 },
        },
        [CORTO]: {
          '& .lg-hero': { pt: '14px', pb: '12px' },
          '& .lg-logo': { width: 82, height: 82 },
          '& .lg-h1': { fontSize: '30px !important', marginTop: '8px' },
          '& .lg-tag': { mt: 0.5, fontSize: 12 },
          '& .lg-form .MuiInputBase-input': { py: 1.5 },
          '& .lg-btn': { height: 50, mt: 1.5, fontSize: 16 },
          '& .lg-legal': { mt: 1, fontSize: 11.5, lineHeight: 1.45 },
        },
        [MUY_CORTO]: {
          '& .lg-hero': { pt: '8px', pb: '8px' },
          '& .lg-logo': { width: 62, height: 62 },
          '& .lg-h1': { fontSize: '25px !important', marginTop: '4px' },
          '& .lg-tag': { display: 'none' },
          '& .lg-form .MuiInputBase-input': { py: 1.2 },
          '& .lg-btn': { height: 46, mt: 1 },
        },
        ...sinMovimiento,
      }}
    >
      <Aurora />
      <Heroe />

      {/* ───────── FORMULARIO ───────── */}
      <Box
        component="section"
        className="lg-lado"
        sx={{
          position: 'relative', zIndex: 1, overflow: 'hidden', flex: 'none',
          width: { md: 420 }, mx: { xs: 2, md: 'auto' }, mb: 'calc(16px + env(safe-area-inset-bottom))',
          willChange: 'transform',
          animation: `${panelAbajo} .7s ${curvaSuave} .4s both`,
          borderRadius: '34px',
          background: 'rgba(255,255,255,.11)',
          border: '1px solid rgba(255,255,255,.22)',
          boxShadow: '0 30px 60px -20px rgba(0,0,0,.6)',
          display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', justifyItems: 'center',
          px: 2.25, pt: 2.5, pb: 1.75,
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
            background: 'transparent',
            borderRadius: '34px',
            p: 0.5,
            boxShadow: 'none',
          }}
        >
          <Typography component="h2" sx={soloLectores}>Inicia sesión</Typography>

          <Stack className="lg-campos" spacing={1.25}>
            <TextField
              placeholder="Usuario o correo"
              value={usuario}
              onChange={(e) => setUsuario(e.target.value)}
              autoComplete="username"
              autoFocus={esDesktop}
              fullWidth
              sx={{ ...campo, ...entraForm(0.28) }}
              slotProps={{
                htmlInput: { 'aria-label': 'Usuario o correo electrónico', autoCapitalize: 'none', autoCorrect: 'off', spellCheck: false },
                input: { startAdornment: <InputAdornment position="start" sx={{ ml: 1.25 }}><PersonOutline sx={{ color: c.icono }} /></InputAdornment> },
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
                  startAdornment: <InputAdornment position="start" sx={{ ml: 1.25 }}><LockOutlined sx={{ color: c.icono }} /></InputAdornment>,
                  endAdornment: (
                    <InputAdornment position="end" sx={{ mr: 0.5 }}>
                      <IconButton
                        aria-label={verClave ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                        aria-pressed={verClave}
                        onClick={() => setVerClave((v) => !v)}
                        onMouseDown={(e) => e.preventDefault()}
                        sx={{ color: c.icono }}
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
            <Typography sx={{ mt: 1, ml: 2, fontSize: 13, color: '#F2C16B' }}>Bloq Mayús está activado</Typography>
          </Collapse>
          <Collapse in={!!error}>
            <Alert severity="error" variant="outlined" sx={{ mt: 1.5, borderRadius: '18px', alignItems: 'center', color: '#FFD9D5', borderColor: 'rgba(255,160,150,.55)', background: 'rgba(120,25,20,.35)', '& .MuiAlert-icon': { color: '#FFA89E' } }}>{error}</Alert>
          </Collapse>

          <Stack direction="row" sx={{ ...entraForm(0.4), mt: 1.25, alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
            <FormControlLabel
              sx={{ m: 0, '& .MuiCheckbox-root': { p: 0.75, mr: 0.5, color: 'rgba(255,255,255,.55)', '&.Mui-checked': { color: c.enlace } } }}
              control={<Checkbox checked={recordar} onChange={(e) => setRecordar(e.target.checked)} />}
              label={<Typography sx={{ fontSize: 13.5, fontWeight: 500, color: c.texto, whiteSpace: 'nowrap', '@media (max-width: 359.95px)': { whiteSpace: 'normal', fontSize: 12.5, lineHeight: 1.25 } }}>Mantener sesión</Typography>}
            />
            <Link component="button" type="button" underline="hover" onClick={() => setAyuda((v) => !v)} sx={{ ...tocable, fontSize: 13, fontWeight: 500, color: c.enlace, textAlign: 'right', lineHeight: 1.25 }}>
              ¿La olvidaste?
            </Link>
          </Stack>
          <Collapse in={ayuda}>
            <Alert severity="info" variant="outlined" sx={{ mt: 1, borderRadius: '18px', color: '#DDF4F5', borderColor: 'rgba(159,227,229,.45)', '& .MuiAlert-icon': { color: '#9FE3E5' } }}>
              Pídele al administrador que restablezca tu contraseña.
            </Alert>
          </Collapse>
          {recordar && (
            <Typography sx={{ mt: 0.25, ml: 4.25, fontSize: 12, color: c.suave, lineHeight: 1.4 }}>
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
              mt: 1.75, height: 58, borderRadius: 999, fontSize: 17, fontWeight: 700, textTransform: 'none',
              position: 'relative', overflow: 'hidden',
              background: 'linear-gradient(95deg, #B9EFE0, #85CED1)',
              color: '#0C2A2E',
              boxShadow: '0 14px 34px -10px rgba(133,206,209,.7)',
              transition: 'transform .2s, box-shadow .2s',
              '&:hover': { transform: 'translateY(-2px)' },
              '&:active': { transform: 'scale(.99)' },
              '&::after': { content: '""', position: 'absolute', top: 0, bottom: 0, width: '34%', background: 'linear-gradient(90deg, transparent, rgba(255,255,255,.3), transparent)', transform: 'translateX(-120%) skewX(-18deg)' },
              '&:hover::after': { animation: `${brillo} .9s ease` },
              '&.Mui-disabled': { color: '#0C2A2E', background: 'linear-gradient(135deg, #8FCFC4, #6FADB0)' },
            }}
          >
            {cargando ? <CircularProgress size={24} thickness={5} sx={{ color: '#0C2A2E' }} aria-label="Ingresando" /> : 'Ingresar'}
          </Button>

          <Typography className="lg-legal" sx={{ ...entraForm(0.7), mt: 2, fontSize: 12, lineHeight: 1.6, color: c.texto, textAlign: 'center' }}>
            Al ingresar aceptas los{' '}
            <Link component={RouterLink} to="/terminos" underline="always" sx={{ ...tocable, color: c.enlace, fontWeight: 600 }}>Términos</Link>
            {' '}y la{' '}
            <Link component={RouterLink} to="/privacidad" underline="always" sx={{ ...tocable, color: c.enlace, fontWeight: 600 }}>Privacidad</Link>.
          </Typography>
        </Box>
      </Box>
      {entrando && <Bienvenida {...entrando} />}
    </Box>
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
