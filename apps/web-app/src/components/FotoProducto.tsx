// Miniatura de la foto de un producto que se amplía:
// - con mouse: al pasar el puntero aparece una ventana flotante con la foto grande;
// - en celular (o con clic/teclado): se abre a pantalla completa.
import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { createPortal } from 'react-dom'
import { Box, Button, SwipeableDrawer, Typography } from '@mui/material'
import ScienceOutlined from '@mui/icons-material/ScienceOutlined'
import VerifiedUserOutlined from '@mui/icons-material/VerifiedUserOutlined'
import ImageOutlined from '@mui/icons-material/ImageOutlined'
import OpenInFullRounded from '@mui/icons-material/OpenInFullRounded'
import { useAtras } from '../utils/atras'
import { IcCerrar } from './iconos'
import type { InfoFoto } from './fotoInfo'

const ANCHO = 340 // tamaño de la ventana flotante

const Codigo = () => (
  <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M5 5v14M8.5 5v14M12 5v14M15.5 5v14M19 5v14" /></svg>
)
/** Ícono de cada dato de la tarjeta del producto. */
const iconoDato = (k: string) => (k === 'EAN' ? <Codigo /> : k.startsWith('Registro') ? <VerifiedUserOutlined sx={{ fontSize: 34 }} /> : <ScienceOutlined sx={{ fontSize: 34 }} />)

export default function FotoProducto({ src, nombre, size = 40, info, directa = false }: {
  src: string; nombre: string; size?: number; info?: InfoFoto
  /** Al tocar abre la foto a pantalla completa, sin pasar por la tarjeta del producto. */
  directa?: boolean
}) {
  const ref = useRef<HTMLButtonElement>(null)
  const temporizador = useRef(0)
  const [flotante, setFlotante] = useState<{ x: number; y: number } | null>(null)
  const [hoja, setHoja] = useState(false)
  // El panel se monta la primera vez que se abre: antes cada miniatura de la lista tenía el suyo, con oyentes táctiles en todo el documento
  const [hojaMontada, setHojaMontada] = useState(false)
  if (hoja && !hojaMontada) setHojaMontada(true)
  const [completa, setCompleta] = useState(false)
  const conMouse = typeof window !== 'undefined' && window.matchMedia('(hover: hover) and (pointer: fine)').matches

  const mostrar = () => {
    if (!conMouse) return
    window.clearTimeout(temporizador.current)
    temporizador.current = window.setTimeout(() => {
      const r = ref.current?.getBoundingClientRect()
      if (!r) return
      const alto = ANCHO + 44
      // A la derecha de la miniatura; si no cabe, a la izquierda. Siempre dentro de la pantalla.
      const x = r.right + 12 + ANCHO < window.innerWidth ? r.right + 12 : Math.max(8, r.left - 12 - ANCHO)
      const y = Math.min(Math.max(8, r.top + r.height / 2 - alto / 2), window.innerHeight - alto - 8)
      setFlotante({ x, y })
    }, 120)
  }
  const ocultar = () => {
    window.clearTimeout(temporizador.current)
    setFlotante(null)
  }

  const abrir = (e: MouseEvent) => {
    e.stopPropagation() // en Inventario la fila abre el kardex: la foto no debe dispararlo
    ocultar()
    if (directa) setCompleta(true)
    else setHoja(true)
  }

  useEffect(() => {
    if (!completa) return
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        setCompleta(false)
      }
    }
    document.addEventListener('keydown', h, true)
    return () => document.removeEventListener('keydown', h, true)
  }, [completa])

  useEffect(() => () => window.clearTimeout(temporizador.current), [])
  // Abierta directamente, «atrás» del teléfono solo cierra la foto
  useAtras(directa && completa, () => setCompleta(false))

  return (
    <>
      <button
        ref={ref}
        type="button"
        className="foto-mini"
        aria-label={`Ampliar imagen de ${nombre}`}
        onMouseEnter={mostrar}
        onMouseLeave={ocultar}
        onFocus={mostrar}
        onBlur={ocultar}
        onClick={abrir}
        style={{ width: size, height: size }}
      >
        <img className="pimg" src={src} alt="" loading="lazy" decoding="async" width={size} height={size} style={{ width: size, height: size }} />
      </button>

      {flotante && createPortal(
        <div className="foto-flota" style={{ left: flotante.x, top: flotante.y, width: ANCHO }} aria-hidden="true">
          <img src={src} alt="" />
          <span>{nombre}</span>
        </div>,
        document.body,
      )}

      {hojaMontada && <SwipeableDrawer
        anchor="bottom"
        open={hoja}
        onOpen={() => setHoja(true)}
        onClose={() => setHoja(false)}
        disableSwipeToOpen
        slotProps={{
          paper: {
            sx: {
              maxWidth: 520, mx: 'auto', mb: 'env(safe-area-inset-bottom)', height: 'min(72dvh, 620px)', borderRadius: '30px 30px 0 0',
              overflow: 'hidden', bgcolor: '#06241B', color: '#fff',
            },
          },
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* La foto ocupa toda la tarjeta; el texto va encima, sobre un degradado oscuro */}
        <Box component="img" src={src} alt={`Imagen de ${nombre}`} sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
        <Box aria-hidden="true" sx={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg, rgba(4,26,20,.18) 0%, rgba(4,26,20,0) 24%, rgba(4,26,20,.55) 50%, rgba(4,26,20,.9) 70%, rgba(4,26,20,.97) 100%)' }} />
        <Box aria-hidden="true" sx={{ position: 'absolute', top: 10, left: '50%', transform: 'translateX(-50%)', width: 44, height: 5, borderRadius: 5, bgcolor: 'rgba(255,255,255,.55)', zIndex: 2 }} />
        <Button
          onClick={() => { setHoja(false); setCompleta(true) }}
          startIcon={<OpenInFullRounded sx={{ fontSize: 20 }} />}
          sx={{ position: 'absolute', top: 18, right: 14, zIndex: 2, height: 42, px: 2, borderRadius: 999, textTransform: 'none', fontWeight: 600, fontSize: 15, color: '#fff', bgcolor: 'rgba(31, 52, 56,.72)', backdropFilter: 'blur(8px)', '&:hover': { bgcolor: 'rgba(31, 52, 56,.88)' } }}
        >
          Ver
        </Button>
        <Box sx={{ position: 'relative', zIndex: 1, mt: 'auto', px: 2.5, pb: 2.25, pt: 2, display: 'flex', flexDirection: 'column', height: '100%', justifyContent: 'flex-end' }}>
          <Typography component="h2" sx={{ fontSize: 32, fontWeight: 700, letterSpacing: '-.025em', lineHeight: 1.08, color: '#fff', textShadow: '0 1px 12px rgba(0,0,0,.35)' }}>
            {nombre}
          </Typography>
          {info?.subtitulo && <Typography sx={{ mt: .5, fontSize: 18, color: 'rgba(255,255,255,.72)' }}>{info.subtitulo}</Typography>}
          {info && info.datos.length > 0 && (
            <Box sx={{ mt: 2.5, display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', rowGap: 2.25 }}>
              {info.datos.map((d, i) => {
                const ultimoImpar = info.datos.length % 2 === 1 && i === info.datos.length - 1
                return (
                  <Box key={d.k} sx={{ gridColumn: ultimoImpar ? 'span 2' : undefined, minWidth: 0, display: 'flex', alignItems: 'center', gap: 1.25, pl: i % 2 === 1 && !ultimoImpar ? 2 : 0, borderLeft: i % 2 === 1 && !ultimoImpar ? '1px solid rgba(255,255,255,.28)' : 'none' }}>
                    <Box sx={{ display: 'flex', flex: 'none', color: '#fff', opacity: .95 }}>{iconoDato(d.k)}</Box>
                    <Box sx={{ minWidth: 0 }}>
                      <Typography sx={{ fontSize: 15.5, color: 'rgba(255,255,255,.7)', lineHeight: 1.2 }}>{d.k}</Typography>
                      <Typography sx={{ fontSize: d.mono ? 15.5 : 19, fontWeight: 700, color: '#fff', lineHeight: 1.25, letterSpacing: d.mono ? '-.01em' : undefined, whiteSpace: d.mono && d.v.length <= 16 ? 'nowrap' : undefined, overflowWrap: 'anywhere' }}>{d.v}</Typography>
                    </Box>
                  </Box>
                )
              })}
            </Box>
          )}
          <Box sx={{ mt: 3, display: 'flex', gap: 1.25, pb: 'calc(4px + env(safe-area-inset-bottom))' }}>
            <Button
              fullWidth
              variant="contained"
              onClick={() => { setHoja(false); setCompleta(true) }}
              startIcon={<ImageOutlined sx={{ fontSize: 26 }} />}
              sx={{ height: 54, borderRadius: 999, textTransform: 'none', fontWeight: 700, fontSize: 17, background: '#14774F', boxShadow: '0 8px 20px -8px rgba(20,119,79,.8)', '&:hover': { background: '#0F6341' } }}
            >
              Ver foto completa
            </Button>
            <Button
              variant="outlined"
              onClick={() => setHoja(false)}
              sx={{ height: 54, borderRadius: 999, textTransform: 'none', fontWeight: 700, fontSize: 17, px: 3, color: '#fff', borderColor: 'rgba(255,255,255,.55)', borderWidth: 1.5, '&:hover': { borderColor: '#fff', bgcolor: 'rgba(255,255,255,.08)' } }}
            >
              Cerrar
            </Button>
          </Box>
        </Box>
      </SwipeableDrawer>}

      {completa && createPortal(
        <div className="foto-completa" role="dialog" aria-modal="true" aria-label={`Imagen de ${nombre}`} onClick={() => setCompleta(false)}>
          <button type="button" className="foto-cerrar" aria-label="Cerrar imagen" onClick={() => setCompleta(false)}><IcCerrar size={22} /></button>
          <img src={src} alt={`Imagen de ${nombre}`} onClick={(e) => e.stopPropagation()} />
          <span>{nombre}</span>
        </div>,
        document.body,
      )}
    </>
  )
}
