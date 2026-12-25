import { useRef, useState, type FormEvent, type KeyboardEvent, memo } from 'react'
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
    borderRadius: { xs: '17px', md: 999 },
    background: { xs: 'rgba(255,255,255,.12)', md: 'rgba(3,32,27,.42)' },
    pl: 0.75,
    transition: 'box-shadow .2s',
    '& fieldset': { borderColor: { xs: 'rgba(255,255,255,.16)', md: 'transparent' } },
    '&:hover fieldset': { borderColor: { xs: 'rgba(255,255,255,.3)', md: 'rgba(44,230,180,.35)' } },
    '&.Mui-focused': { boxShadow: { xs: '0 0 0 4px rgba(133,206,209,.22)', md: '0 0 0 4px rgba(44,230,180,.16)' } },
    '&.Mui-focused fieldset': { borderColor: { xs: '#9FE3E5', md: '#2CE6B4' }, borderWidth: 1.5 },
  },
  '& .MuiInputBase-input': {
    py: { xs: 1.75, md: 2 }, pl: 1.5, pr: 1.5, fontSize: 16, borderRadius: { xs: '17px', md: 999 },
    color: '#fff',
    '&::placeholder': { color: { xs: '#C4DEDF', md: '#A9C9C1' }, opacity: 1 },
    // El autocompletado del navegador pintaba un recuadro azul pegado al texto.
    '&:-webkit-autofill': { WebkitBoxShadow: '0 0 0 100px #2A4B50 inset', WebkitTextFillColor: '#fff', caretColor: '#fff', borderRadius: '17px' },
    '@media (min-width: 900px)': {
      '&:-webkit-autofill': { WebkitBoxShadow: '0 0 0 100px #0B3A32 inset', WebkitTextFillColor: '#fff', caretColor: '#fff', borderRadius: 999 },
    },
  },
}

/** Colores que cambian entre el celular (vidrio sobre la aurora) y el computador (formulario sobre verde). */
const c = {
  titulo: '#fff',
  sub: '#A9C9C1',
  icono: { xs: '#fff', md: '#C7DDD7' },
  texto: { xs: '#E4F2F2', md: '#E4F0ED' },
  enlace: { xs: '#9FE3E5', md: '#2CE6B4' },
  suave: { xs: '#B5D0D2', md: '#8FB3AA' },
}

/** Parte fija de la pantalla: no depende de lo que se escribe, así que no se vuelve a calcular en cada tecla. */
const PanelBlanco = memo(function PanelBlanco() {
  return (
    <>
      <Box aria-hidden="true" sx={{ display: { xs: 'none', md: 'block' }, position: 'absolute', inset: 0, zIndex: 0 }}><Arcos id="ar-pc" /></Box>
      {/* ───────── PANEL BLANCO (solo computador): marca, ilustración y pie ───────── */}
      <Box
        aria-hidden="true"
        className="lg-blob"
        sx={{ display: { xs: 'none', md: 'block' }, position: 'absolute', left: 0, top: 0, bottom: 0, width: '100%', zIndex: 0, pointerEvents: 'none' }}
      >
        <svg viewBox="0 0 1076 673" preserveAspectRatio="none" width="100%" height="100%" style={{ position: 'absolute', inset: 0, display: 'block' }}>
          <path transform="scale(.84 1)" d="M0 0H412.1C412.6 4.5 413.5 18.7 415.3 26.9C417.1 35.1 419.8 41.8 422.9 49.1C425.9 56.4 429.3 63.4 433.6 70.7C437.9 78.0 443.3 85.5 448.7 92.9C454.1 100.3 459.8 107.7 465.9 115.1C472.0 122.5 478.7 130.0 485.3 137.3C491.9 144.6 498.7 151.5 505.7 158.8C512.7 166.1 520.0 173.6 527.2 181.0C534.4 188.4 541.6 195.9 548.8 203.2C556.0 210.5 563.3 217.5 570.3 224.8C577.3 232.1 584.1 239.6 590.7 247.0C597.3 254.4 604.0 261.9 610.1 269.2C616.2 276.5 621.9 283.4 627.3 290.7C632.7 298.0 637.9 305.5 642.4 312.9C646.9 320.3 650.8 327.9 654.2 335.2C657.6 342.5 660.3 349.4 662.8 356.7C665.3 364.0 667.7 371.5 669.3 378.9C670.9 386.3 671.8 393.7 672.5 401.1C673.2 408.5 673.6 416.0 673.6 423.3C673.6 430.6 673.0 437.6 672.5 444.9C672.0 452.2 671.4 459.7 670.3 467.1C669.2 474.5 667.8 482.0 666.0 489.3C664.2 496.6 662.1 503.5 659.6 510.8C657.1 518.1 653.9 525.6 651.0 533.0C648.1 540.4 645.8 547.9 642.4 555.2C639.0 562.5 634.5 569.5 630.5 576.8C626.5 584.1 623.0 591.6 618.7 599.0C614.4 606.4 609.2 613.9 604.7 621.2C600.2 628.5 596.3 635.4 591.8 642.7C587.3 650.0 581.2 659.9 577.8 664.9C574.4 669.9 572.5 671.6 571.4 673H0Z" fill="#F7FBF9" />
        </svg>
        <svg viewBox="0 0 1076 673" width="100%" height="100%" style={{ position: 'absolute', inset: 0, display: 'block' }}>
          <circle cx="250" cy="130" r="36" fill="#DDEFE8" opacity=".75" /><circle cx="150" cy="170" r="20" fill="#DDEFE8" opacity=".8" /><circle cx="400" cy="330" r="14" fill="#DDEFE8" opacity=".9" />
          <circle cx="470" cy="470" r="22" fill="#DDEFE8" opacity=".8" /><circle cx="440" cy="560" r="16" fill="#DDEFE8" opacity=".7" /><circle cx="480" cy="600" r="26" fill="#DDEFE8" opacity=".7" /><circle cx="25" cy="520" r="24" fill="#DDEFE8" opacity=".6" />
        </svg>
        <Stack sx={{ position: 'absolute', left: 56, top: 46, bottom: 46, width: 400, justifyContent: 'space-between' }}>
          <Stack direction="row" sx={{ alignItems: 'center', gap: 1.5 }}>
            <Box sx={{ width: 46, height: 46 }}><LogoF id="lf-g2" /></Box>
            <Typography sx={{ fontSize: 26, fontWeight: 700, letterSpacing: '-.035em', color: '#0A2A30', lineHeight: 1 }}>
              Farma<Box component="span" sx={{ color: '#14A37A' }}>Control</Box>
            </Typography>
          </Stack>
          <Box sx={{ mb: 4 }}>
            <Typography component="p" sx={{ fontSize: 40, fontWeight: 800, letterSpacing: '-.045em', lineHeight: 1.08, color: '#0A2A30' }}>
              Cada caja con su lote. <Box component="span" sx={{ color: '#14A37A' }}>Cada lote a tiempo.</Box>
            </Typography>
            <Typography sx={{ mt: 2.5, fontSize: 15.5, lineHeight: 1.6, color: '#4C6F68', maxWidth: 340 }}>
              Control. Eficiencia. Tranquilidad.
            </Typography>
          </Box>
          <Box />
        </Stack>
      </Box>

    </>
  )
})

/** Cabecera del celular: la marca entre dos anillos y el lema. */
const Heroe = memo(function Heroe() {
  return (
    <Box
      component="section"
      className="lg-hero"
      sx={{
        position: 'relative', zIndex: 1, flex: '1 0 auto', color: '#fff', textAlign: 'center',
        display: { xs: 'flex', md: 'none' }, flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        px: 3, pt: 'max(28px, env(safe-area-inset-top))', pb: 3,
      }}
    >
      <Box className="lg-anillo" sx={{ display: 'grid', placeItems: 'center', width: 132, height: 132, borderRadius: '50%', border: '1px solid rgba(255,255,255,.18)', background: 'rgba(255,255,255,.05)' }}>
        <Box sx={{ display: 'grid', placeItems: 'center', width: '79%', height: '79%', borderRadius: '50%', border: '1px solid rgba(255,255,255,.28)' }}>
          <Box
            sx={{
              width: '65%', height: '65%', filter: 'drop-shadow(0 10px 18px rgba(0,0,0,.25))',
              '& path, & .pix': { transformBox: 'fill-box', transformOrigin: 'center' },
              '& path': { animation: `${logoA} .6s ${curvaSuave} .05s both` },
              '& .pix': { animation: `${logoB} .45s ${curvaSuave} .3s both` },
            }}
          >
            <LogoF />
          </Box>
        </Box>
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

/** En el celular el título se oculta a la vista, pero lo siguen leyendo los lectores de pantalla. */
const soloComputador = {
  '@media (max-width: 899.95px)': { position: 'absolute', width: 1, height: 1, overflow: 'hidden', clipPath: 'inset(50%)', whiteSpace: 'nowrap' },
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
        overflowX: { xs: 'hidden', md: 'visible' },
        display: { xs: 'flex', md: 'grid' },
        flexDirection: 'column',
        gridTemplateColumns: { md: 'minmax(0,1fr)' },
        gridTemplateRows: { md: '1fr' },
        placeItems: { md: 'center' },
        background: {
          xs: '#0C2226',
          md: 'radial-gradient(circle at 8% 12%, rgba(44,230,180,.16) 0 70px, transparent 71px), radial-gradient(circle at 92% 86%, rgba(44,230,180,.12) 0 110px, transparent 111px), radial-gradient(circle at 78% 8%, rgba(255,255,255,.06) 0 46px, transparent 47px), radial-gradient(circle at 14% 88%, rgba(255,255,255,.05) 0 60px, transparent 61px), radial-gradient(120% 100% at 0% 0%, #0E5A4B 0%, #073A33 50%, #04262A 100%)',
        },
        [MEDIO]: {
          '& .lg-hero': { pt: '20px', pb: '16px' },
          '& .lg-btn': { height: 54, mt: 1.75 },
          '& .lg-goo': { height: 48, mt: 1.25 },
        },
        [CORTO]: {
          '& .lg-hero': { pt: '14px', pb: '12px' },
          '& .lg-anillo': { width: 100, height: 100 },
          '& .lg-h1': { fontSize: '30px !important', marginTop: '8px' },
          '& .lg-tag': { mt: 0.5, fontSize: 12 },
          '& .lg-form .MuiInputBase-input': { py: 1.5 },
          '& .lg-btn': { height: 50, mt: 1.5, fontSize: 16 },
          '& .lg-goo': { height: 44, mt: 1 },
          '& .lg-legal': { mt: 1, fontSize: 11.5, lineHeight: 1.45 },
        },
        [MUY_CORTO]: {
          '& .lg-hero': { pt: '8px', pb: '8px' },
          '& .lg-anillo': { width: 76, height: 76 },
          '& .lg-h1': { fontSize: '25px !important', marginTop: '4px' },
          '& .lg-tag': { display: 'none' },
          '& .lg-form .MuiInputBase-input': { py: 1.2 },
          '& .lg-btn': { height: 46, mt: 1 },
          '& .lg-goo': { height: 42 },
        },
        ...sinMovimiento,
      }}
    >
      <Box
        className="lg-marco"
        sx={{
          display: { xs: 'contents', md: 'flex' },
          position: { md: 'relative' }, overflow: { md: 'hidden' },
          width: { md: 'min(1180px, 94vw)' }, height: { md: 'min(720px, 92dvh)' },
          borderRadius: { md: '38px' },
          background: { md: 'linear-gradient(135deg, #14614F 0%, #0C4A3E 100%)' },
          boxShadow: { md: '0 50px 100px -40px rgba(0,0,0,.65), 0 0 0 1px rgba(255,255,255,.06)' },
          animation: { md: `${subir} .7s ${curvaSuave} both` },
        }}
      >
      <Aurora />
      <PanelBlanco />
      <Heroe />

      {/* ───────── FORMULARIO ───────── */}
      <Box
        component="section"
        className="lg-lado"
        sx={{
          position: 'relative', overflow: 'hidden', flex: 'none',
          mx: { xs: 2, md: 0 }, mb: { xs: 'calc(16px + env(safe-area-inset-bottom))', md: 0 },
          willChange: 'transform',
          animation: { xs: `${panelAbajo} .7s ${curvaSuave} .4s both`, md: 'none' },
          borderRadius: { xs: '34px', md: 0 },
          background: { xs: 'rgba(255,255,255,.11)', md: 'transparent' },
          border: { xs: '1px solid rgba(255,255,255,.22)', md: 0 },
          boxShadow: { xs: '0 30px 60px -20px rgba(0,0,0,.6)', md: 'none' },
          zIndex: 1, ml: { md: 'auto' }, width: { md: '41%' }, height: { md: '100%' },
          display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', placeItems: { xs: 'start center', md: 'center' },
          px: { xs: 2.25, md: 0 }, pr: { md: 6 }, pt: { xs: 2.5, md: 3 }, pb: { xs: 1.75, md: 3 },
        }}
      >
        <Box
          component="form"
          className="lg-form"
          ref={formRef}
          onSubmit={enviar}
          noValidate
          sx={{
            position: 'relative', zIndex: 1, width: '100%', maxWidth: { xs: 440, md: 380 },
            background: 'transparent',
            borderRadius: '34px',
            p: { xs: 0.5, md: 0 },
            boxShadow: 'none',
          }}
        >
          <Typography component="h2" sx={{ ...entraForm(0.16), ...soloComputador, fontSize: 38, fontWeight: 800, letterSpacing: '-.045em', color: c.titulo, lineHeight: 1.1 }}>
            Inicia sesión
          </Typography>
          <Typography className="lg-sub" sx={{ ...entraForm(0.2), display: { xs: 'none', md: 'block' }, mt: 1, fontSize: 16.5, color: c.sub }}>
            Accede a tu cuenta de FarmaControl
          </Typography>

          <Stack className="lg-campos" spacing={{ xs: 1.25, md: 2 }} sx={{ mt: { xs: 0, md: 3.75 } }}>
            <TextField
              placeholder={esDesktop ? 'Usuario o correo electrónico' : 'Usuario o correo'}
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
              sx={{ m: 0, '& .MuiCheckbox-root': { p: 0.75, mr: 0.5, color: { xs: 'rgba(255,255,255,.55)', md: '#8FB3AA' }, '&.Mui-checked': { color: c.enlace } } }}
              control={<Checkbox checked={recordar} onChange={(e) => setRecordar(e.target.checked)} />}
              label={<Typography sx={{ fontSize: { xs: 13.5, md: 14 }, fontWeight: 500, color: c.texto, whiteSpace: 'nowrap', '@media (max-width: 359.95px)': { whiteSpace: 'normal', fontSize: 12.5, lineHeight: 1.25 } }}>{esDesktop ? 'Mantener sesión iniciada' : 'Mantener sesión'}</Typography>}
            />
            <Link component="button" type="button" underline="hover" onClick={() => setAyuda((v) => !v)} sx={{ fontSize: { xs: 13, md: 13.5 }, fontWeight: 500, color: c.enlace, textAlign: 'right', lineHeight: 1.25 }}>
              {esDesktop ? '¿Olvidaste tu contraseña?' : '¿La olvidaste?'}
            </Link>
          </Stack>
          <Collapse in={ayuda}>
            <Alert severity="info" variant="outlined" sx={{ mt: 1, borderRadius: '18px', color: '#DDF4F5', borderColor: 'rgba(159,227,229,.45)', '& .MuiAlert-icon': { color: '#9FE3E5' } }}>
              Pídele al administrador que restablezca tu contraseña.
            </Alert>
          </Collapse>
          {recordar && (
            <Typography sx={{ mt: 0.25, ml: 4.25, fontSize: 12, color: { xs: '#B5D0D2', md: '#8FB3AA' }, lineHeight: 1.4 }}>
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
              mt: { xs: 1.75, md: 2.5 }, height: 58, borderRadius: 999, fontSize: 17, fontWeight: 700, textTransform: 'none',
              position: 'relative', overflow: 'hidden',
              background: { xs: 'linear-gradient(95deg, #B9EFE0, #85CED1)', md: 'linear-gradient(135deg, #2CE6B4 0%, #14A37A 100%)' },
              color: { xs: '#0C2A2E', md: '#05352C' },
              boxShadow: { xs: '0 14px 34px -10px rgba(133,206,209,.7)', md: '0 16px 30px -14px rgba(44,230,180,.55)' },
              transition: 'transform .2s, box-shadow .2s',
              '&:hover': { transform: 'translateY(-2px)' },
              '&:active': { transform: 'scale(.99)' },
              '&::after': { content: '""', position: 'absolute', top: 0, bottom: 0, width: '34%', background: 'linear-gradient(90deg, transparent, rgba(255,255,255,.3), transparent)', transform: 'translateX(-120%) skewX(-18deg)' },
              '&:hover::after': { animation: `${brillo} .9s ease` },
              '&.Mui-disabled': { color: '#0C2A2E', background: 'linear-gradient(135deg, #8FCFC4, #6FADB0)' },
              '@media (min-width: 900px)': { '&.Mui-disabled': { color: '#05352C', background: 'linear-gradient(135deg, #7FD9BE, #5DBBA2)' } },
            }}
          >
            {cargando ? <CircularProgress size={24} thickness={5} sx={{ color: { xs: '#0C2A2E', md: '#fff' } }} aria-label="Ingresando" /> : 'Ingresar'}
          </Button>

          <Divider className="lg-div" sx={{ ...entraForm(0.52), display: { xs: 'none', md: 'flex' }, my: 2, fontSize: 13, color: c.suave, '&::before, &::after': { borderColor: { md: 'rgba(255,255,255,.16)' } } }}>o</Divider>

          <Button
            className="lg-goo"
            variant="outlined"
            fullWidth
            disabled
            startIcon={<LogoGoogle />}
            sx={{
              ...entraForm(0.58),
              mt: { xs: 1.25, md: 0 }, height: { xs: 50, md: 54 }, borderRadius: 999, textTransform: 'none', fontSize: { xs: 14.5, md: 15.5 }, fontWeight: 600, whiteSpace: 'nowrap', px: 1.5,
              borderColor: 'rgba(255,255,255,.22)', borderWidth: 1.5,
              '&.Mui-disabled': { color: '#fff', borderColor: 'rgba(255,255,255,.22)', borderWidth: 1.5 },
              '&.Mui-disabled .MuiButton-startIcon': { opacity: 0.8 },
            }}
          >
            Continuar con Google
            <Chip label={esDesktop ? 'Próximamente' : 'Pronto'} size="small" sx={{ ml: 1, height: 20, fontSize: 10.5, fontWeight: 700, background: { xs: 'rgba(255,255,255,.16)', md: 'rgba(44,230,180,.16)' }, color: { xs: '#E4F2F2', md: '#2CE6B4' } }} />
          </Button>

          <Typography className="lg-legal" sx={{ ...entraForm(0.7), mt: { xs: 1.5, md: 2.5 }, fontSize: { xs: 12, md: 12.5 }, lineHeight: 1.6, color: c.suave, textAlign: 'center' }}>
            Al ingresar aceptas los{' '}
            <Link component={RouterLink} to="/terminos" underline="always" sx={{ color: c.enlace, fontWeight: 600 }}>{esDesktop ? 'Términos y condiciones' : 'Términos'}</Link>
            {' '}y la{' '}
            <Link component={RouterLink} to="/privacidad" underline="always" sx={{ color: c.enlace, fontWeight: 600 }}>{esDesktop ? 'Política de privacidad' : 'Privacidad'}</Link>.
          </Typography>
        </Box>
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
