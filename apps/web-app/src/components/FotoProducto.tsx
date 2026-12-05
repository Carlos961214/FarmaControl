// Miniatura de la foto de un producto que se amplía:
// - con mouse: al pasar el puntero aparece una ventana flotante con la foto grande;
// - en celular (o con clic/teclado): se abre a pantalla completa.
import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { createPortal } from 'react-dom'
import { Box, Button, SwipeableDrawer, Typography } from '@mui/material'
import { IcCerrar } from './iconos'
import type { InfoFoto } from './fotoInfo'

const ANCHO = 340 // tamaño de la ventana flotante

export default function FotoProducto({ src, nombre, size = 40, info }: { src: string; nombre: string; size?: number; info?: InfoFoto }) {
  const ref = useRef<HTMLButtonElement>(null)
  const temporizador = useRef(0)
  const [flotante, setFlotante] = useState<{ x: number; y: number } | null>(null)
  const [hoja, setHoja] = useState(false)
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
    setHoja(true)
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
        <img className="pimg" src={src} alt="" width={size} height={size} style={{ width: size, height: size }} />
      </button>

      {flotante && createPortal(
        <div className="foto-flota" style={{ left: flotante.x, top: flotante.y, width: ANCHO }} aria-hidden="true">
          <img src={src} alt="" />
          <span>{nombre}</span>
        </div>,
        document.body,
      )}

      <SwipeableDrawer
        anchor="bottom"
        open={hoja}
        onOpen={() => setHoja(true)}
        onClose={() => setHoja(false)}
        disableSwipeToOpen
        slotProps={{
          paper: {
            sx: {
              maxWidth: 520, mx: 'auto', borderRadius: '26px 26px 0 0', px: 2.25, pt: 1.25,
              pb: 'calc(18px + env(safe-area-inset-bottom))', maxHeight: '92dvh',
            },
          },
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <Box aria-hidden="true" sx={{ width: 38, height: 4, borderRadius: 4, background: '#CFD9D6', mx: 'auto', mb: 1.5 }} />
        <Box
          component="button"
          type="button"
          aria-label={`Ver ${nombre} a pantalla completa`}
          onClick={() => { setHoja(false); setCompleta(true) }}
          sx={{ p: 0, border: 0, background: '#F2F6F5', borderRadius: '18px', overflow: 'hidden', cursor: 'zoom-in', display: 'block', width: '100%' }}
        >
          <Box component="img" src={src} alt={`Imagen de ${nombre}`} sx={{ display: 'block', width: '100%', maxHeight: '46dvh', objectFit: 'contain' }} />
        </Box>
        <Typography component="h2" sx={{ mt: 1.75, fontSize: 21, fontWeight: 800, letterSpacing: '-.03em', color: '#14323A', lineHeight: 1.15 }}>
          {nombre}
        </Typography>
        {info?.subtitulo && <Typography sx={{ mt: 0.25, fontSize: 13.5, color: 'text.secondary' }}>{info.subtitulo}</Typography>}
        {info && info.datos.length > 0 && (
          <Box sx={{ mt: 1.75, display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 1.5 }}>
            {info.datos.map((d, i) => (
              <Box key={d.k} sx={{ gridColumn: info.datos.length % 2 === 1 && i === info.datos.length - 1 ? 'span 2' : undefined, minWidth: 0 }}>
                <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>{d.k}</Typography>
                <Typography sx={{ fontSize: 14.5, fontWeight: 600, color: '#14323A', fontFamily: d.mono ? "'Geist Mono', monospace" : undefined, overflowWrap: 'anywhere' }}>{d.v}</Typography>
              </Box>
            ))}
          </Box>
        )}
        <Box sx={{ mt: 2.25, display: 'flex', gap: 1 }}>
          <Button
            fullWidth
            variant="contained"
            onClick={() => { setHoja(false); setCompleta(true) }}
            sx={{ height: 46, borderRadius: 999, textTransform: 'none', fontWeight: 700, fontSize: 15, background: '#14674A', '&:hover': { background: '#0F5238' } }}
          >
            Ver foto completa
          </Button>
          <Button
            variant="outlined"
            onClick={() => setHoja(false)}
            sx={{ height: 46, borderRadius: 999, textTransform: 'none', fontWeight: 600, px: 2.5, color: '#1E5A4A', borderColor: '#CFE0DB' }}
          >
            Cerrar
          </Button>
        </Box>
      </SwipeableDrawer>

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
