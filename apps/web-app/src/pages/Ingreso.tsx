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
  brillo, creceX, creceY, curvaSuave, halo, logoA, logoB, palabra, panelAbajo, revelar, sinMovimiento, subir,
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
    background: { xs: '#fff', md: 'rgba(3,32,27,.42)' },
    pl: 0.75,
    transition: 'box-shadow .2s',
    '& fieldset': { borderColor: { xs: '#DDE6E4', md: 'transparent' } },
    '&:hover fieldset': { borderColor: { xs: '#B7CDC7', md: 'rgba(44,230,180,.35)' } },
    '&.Mui-focused': { boxShadow: { xs: '0 0 0 4px rgba(30,156,122,.16)', md: '0 0 0 4px rgba(44,230,180,.16)' } },
    '&.Mui-focused fieldset': { borderColor: { xs: '#13A07C', md: '#2CE6B4' }, borderWidth: 1.5 },
  },
  '& .MuiInputBase-input': {
    py: { xs: 1.75, md: 2 }, pl: 1.5, pr: 1.5, fontSize: 16, borderRadius: 999,
    color: { md: '#fff' },
    '&::placeholder': { color: { xs: '#6B7F84', md: '#A9C9C1' }, opacity: 1 },
    // El autocompletado del navegador pintaba un recuadro azul pegado al texto.
    '&:-webkit-autofill': { WebkitBoxShadow: '0 0 0 100px #fff inset', WebkitTextFillColor: '#0A2A30', caretColor: '#0A2A30', borderRadius: 999 },
    '@media (min-width: 900px)': {
      '&:-webkit-autofill': { WebkitBoxShadow: '0 0 0 100px #0B3A32 inset', WebkitTextFillColor: '#fff', caretColor: '#fff' },
    },
  },
}

/** Colores que cambian entre el celular (formulario claro) y el computador (formulario sobre verde). */
const c = {
  titulo: { xs: '#0A2A30', md: '#fff' },
  sub: { xs: '#566C71', md: '#A9C9C1' },
  icono: { xs: '#0A2A30', md: '#C7DDD7' },
  texto: { xs: '#0A2A30', md: '#E4F0ED' },
  enlace: { xs: '#0E8F70', md: '#2CE6B4' },
  suave: { xs: '#6B7F84', md: '#8FB3AA' },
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
        gridTemplateColumns: { xs: 'minmax(0,1fr)', md: 'minmax(0,1fr)' },
        gridTemplateRows: { xs: 'auto minmax(0, 1fr)', md: '1fr' },
        placeItems: { md: 'center' },
        background: {
          xs: 'linear-gradient(150deg, #0B4A47 0%, #052B2D 45%, #031C20 100%)',
          md: 'radial-gradient(circle at 8% 12%, rgba(44,230,180,.16) 0 70px, transparent 71px), radial-gradient(circle at 92% 86%, rgba(44,230,180,.12) 0 110px, transparent 111px), radial-gradient(circle at 78% 8%, rgba(255,255,255,.06) 0 46px, transparent 47px), radial-gradient(circle at 14% 88%, rgba(255,255,255,.05) 0 60px, transparent 61px), radial-gradient(120% 100% at 0% 0%, #0E5A4B 0%, #073A33 50%, #04262A 100%)',
        },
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
        <Stack sx={{ position: 'absolute', left: 52, top: 42, bottom: 36, width: 400, justifyContent: 'space-between' }}>
          <Stack direction="row" sx={{ alignItems: 'center', gap: 1.5 }}>
            <Box sx={{ width: 46, height: 46 }}><LogoF id="lf-g2" /></Box>
            <Typography sx={{ fontSize: 26, fontWeight: 700, letterSpacing: '-.035em', color: '#0A2A30', lineHeight: 1 }}>
              Farma<Box component="span" sx={{ color: '#14A37A' }}>Control</Box>
            </Typography>
          </Stack>
          <Box>
            <Typography sx={{ fontSize: 12, fontWeight: 700, letterSpacing: '.14em', color: '#14A37A', textTransform: 'uppercase', mb: 1.5 }}>
              Inventario por lote y vencimiento
            </Typography>
            <Typography component="p" sx={{ fontSize: 34, fontWeight: 800, letterSpacing: '-.04em', lineHeight: 1.1, color: '#0A2A30' }}>
              Gestiona tu inventario farmacéutico <Box component="span" sx={{ color: '#14A37A' }}>en tiempo real</Box>
            </Typography>
            <Typography sx={{ mt: 2, fontSize: 15, lineHeight: 1.6, color: '#4C6F68' }}>
              Lee el código de la caja y FarmaControl decide qué sale primero, avisa lo que está por vencer y separa lo que ya no se puede dispensar.
            </Typography>
          </Box>
          <Box>
            {[['Código de barras', 'reconoce el producto al instante'], ['FEFO obligatorio', 'sale primero lo que vence antes'], ['Cuarentena a 30 días', 'nada se vence en la farmacia']].map(([t, d]) => (
              <Stack key={t} direction="row" sx={{ alignItems: 'baseline', gap: 1.25, mb: 1 }}>
                <Box sx={{ width: 7, height: 7, borderRadius: '50%', background: '#14A37A', flex: 'none', transform: 'translateY(-1px)' }} />
                <Typography sx={{ fontSize: 13.5, color: '#4C6F68', lineHeight: 1.4 }}><b style={{ color: '#0A2A30' }}>{t}</b> · {d}</Typography>
              </Stack>
            ))}
            <Typography sx={{ mt: 2, fontSize: 12.5, color: '#4C6F68', lineHeight: 1.5 }}>Control. Eficiencia. Tranquilidad.</Typography>
          </Box>
        </Stack>
      </Box>

      {/* ───────── HÉROE ───────── */}
      <Box
        component="section"
        className="lg-hero"
        sx={{
          position: 'relative', overflow: 'hidden', color: '#fff',
          display: { xs: 'flex', md: 'none' }, flexDirection: 'column', justifyContent: 'center',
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
          animation: { xs: `${panelAbajo} .7s ${curvaSuave} .4s both`, md: 'none' },
          borderRadius: { xs: '36px 36px 0 0', md: 0 },
          background: { xs: 'linear-gradient(160deg, #F7FBFA 0%, #FFFFFF 55%, #EEF7F4 100%)', md: 'transparent' },
          zIndex: { md: 1 }, ml: { md: 'auto' }, width: { md: '41%' }, height: { md: '100%' },
          display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', placeItems: { xs: 'start center', md: 'center' },
          px: { xs: 2.5, md: 0 }, pr: { md: 6 }, pt: { xs: 3.5, md: 3 }, pb: { xs: 'calc(46px + env(safe-area-inset-bottom))', md: 3 },
          '&::before': { display: { md: 'none' }, content: '""', position: 'absolute', top: '-12%', right: '-14%', width: '46%', aspectRatio: '1', borderRadius: '50%', background: 'radial-gradient(circle, rgba(167,235,214,.55), transparent 68%)' },
          '&::after': { display: { md: 'none' }, content: '""', position: 'absolute', bottom: '-16%', right: '-10%', width: '42%', aspectRatio: '1', borderRadius: '50%', background: 'radial-gradient(circle, rgba(190,228,255,.45), transparent 68%)' },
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
          <Typography component="h2" sx={{ ...entraForm(0.16), fontSize: { xs: 30, md: 38 }, fontWeight: 800, letterSpacing: '-.045em', color: c.titulo, lineHeight: 1.1 }}>
            Inicia sesión
          </Typography>
          <Typography className="lg-sub" sx={{ ...entraForm(0.2), mt: 1, fontSize: { xs: 15, md: 16.5 }, color: c.sub }}>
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
            <Typography sx={{ mt: 1, ml: 2, fontSize: 13, color: '#B8761A' }}>Bloq Mayús está activado</Typography>
          </Collapse>
          <Collapse in={!!error}>
            <Alert severity="error" variant="outlined" sx={{ mt: 1.5, borderRadius: '18px', alignItems: 'center' }}>{error}</Alert>
          </Collapse>

          <Stack direction="row" sx={{ ...entraForm(0.4), mt: 1.25, alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
            <FormControlLabel
              sx={{ m: 0, '& .MuiCheckbox-root': { p: 0.75, mr: 0.5, color: { xs: '#7C8F93', md: '#8FB3AA' }, '&.Mui-checked': { color: c.enlace } } }}
              control={<Checkbox checked={recordar} onChange={(e) => setRecordar(e.target.checked)} />}
              label={<Typography sx={{ fontSize: { xs: 13.5, md: 14 }, fontWeight: 500, color: c.texto, whiteSpace: 'nowrap', '@media (max-width: 359.95px)': { whiteSpace: 'normal', fontSize: 12.5, lineHeight: 1.25 } }}>Mantener sesión iniciada</Typography>}
            />
            <Link component="button" type="button" underline="hover" onClick={() => setAyuda((v) => !v)} sx={{ fontSize: { xs: 13, md: 13.5 }, fontWeight: 500, color: c.enlace, textAlign: 'right', lineHeight: 1.25 }}>
              ¿Olvidaste tu contraseña?
            </Link>
          </Stack>
          <Collapse in={ayuda}>
            <Alert severity="info" variant="outlined" sx={{ mt: 1, borderRadius: '18px' }}>
              Pídele al administrador que restablezca tu contraseña.
            </Alert>
          </Collapse>
          {recordar && (
            <Typography sx={{ mt: 0.25, ml: 4.25, fontSize: 12, color: { xs: '#7A9094', md: '#8FB3AA' }, lineHeight: 1.4 }}>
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
              background: { xs: 'linear-gradient(135deg, #0E8F70 0%, #0A6E5A 60%, #08574A 100%)', md: 'linear-gradient(135deg, #2CE6B4 0%, #14A37A 100%)' },
              color: { md: '#05352C' },
              boxShadow: { xs: '0 16px 30px -14px rgba(8,87,74,.8)', md: '0 16px 30px -14px rgba(44,230,180,.55)' },
              transition: 'transform .2s, box-shadow .2s',
              '&:hover': { transform: 'translateY(-2px)', boxShadow: '0 20px 34px -14px rgba(8,87,74,.9)' },
              '&:active': { transform: 'scale(.99)' },
              '&::after': { content: '""', position: 'absolute', top: 0, bottom: 0, width: '34%', background: 'linear-gradient(90deg, transparent, rgba(255,255,255,.3), transparent)', transform: 'translateX(-120%) skewX(-18deg)' },
              '&:hover::after': { animation: `${brillo} .9s ease` },
              '&.Mui-disabled': { color: '#fff', background: 'linear-gradient(135deg, #5DBBA2, #4A9C86)' },
              '@media (min-width: 900px)': { '&.Mui-disabled': { color: '#05352C', background: 'linear-gradient(135deg, #7FD9BE, #5DBBA2)' } },
            }}
          >
            {cargando ? <CircularProgress size={24} thickness={5} sx={{ color: '#fff' }} aria-label="Ingresando" /> : 'Ingresar'}
          </Button>

          <Divider className="lg-div" sx={{ ...entraForm(0.52), my: 2, fontSize: 13, color: c.suave, '&::before, &::after': { borderColor: { md: 'rgba(255,255,255,.16)' } } }}>o</Divider>

          <Button
            className="lg-goo"
            variant="outlined"
            fullWidth
            disabled
            startIcon={<LogoGoogle />}
            sx={{
              ...entraForm(0.58),
              height: 54, borderRadius: 999, textTransform: 'none', fontSize: { xs: 14.5, md: 15.5 }, fontWeight: 600, whiteSpace: 'nowrap', px: 1.5,
              borderColor: { xs: '#B9C5C7', md: 'rgba(255,255,255,.25)' }, borderWidth: 1.5,
              '&.Mui-disabled': { color: c.titulo, borderColor: { xs: '#C9D4D5', md: 'rgba(255,255,255,.22)' }, borderWidth: 1.5, background: { xs: '#fff', md: 'transparent' } },
              '&.Mui-disabled .MuiButton-startIcon': { opacity: 0.8 },
            }}
          >
            Continuar con Google
            <Chip label="Próximamente" size="small" sx={{ ml: 1, height: 20, fontSize: 10.5, fontWeight: 700, background: { xs: '#EAF3F0', md: 'rgba(44,230,180,.16)' }, color: { xs: '#1E5A4A', md: '#2CE6B4' } }} />
          </Button>

          <Typography className="lg-legal" sx={{ ...entraForm(0.7), mt: 2.5, fontSize: 12.5, lineHeight: 1.6, color: { xs: '#6B7F84', md: '#8FB3AA' }, textAlign: 'center' }}>
            Al ingresar aceptas los{' '}
            <Link component={RouterLink} to="/terminos" underline="always" sx={{ color: c.enlace, fontWeight: 600 }}>Términos y condiciones</Link>
            {' '}y la{' '}
            <Link component={RouterLink} to="/privacidad" underline="always" sx={{ color: c.enlace, fontWeight: 600 }}>Política de privacidad</Link>.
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
