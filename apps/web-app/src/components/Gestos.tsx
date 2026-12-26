// Gestos táctiles como en las apps del celular: jalar hacia abajo para sincronizar y
// deslizar una fila hacia la izquierda para quitarla.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import * as api from '../api/store'

const UMBRAL = 64

export function JalarSincronizar() {
  const [jalon, setJalon] = useState(0)
  const [cargando, setCargando] = useState(false)
  const estado = useRef({ y0: 0, activo: false, jalon: 0, cargando: false })

  useEffect(() => {
    if (!window.matchMedia('(pointer: coarse)').matches) return
    const e = estado.current
    const alEmpezar = (ev: TouchEvent) => {
      const objetivo = ev.target as HTMLElement | null
      if (e.cargando || window.scrollY > 0 || ev.touches.length !== 1) return
      if (objetivo?.closest('.MuiDialog-root, .MuiDrawer-root, .MuiPopover-root, .voz-fondo, .m-sheet, input, textarea, select, [data-no-jalar]')) return
      // Si las tarjetas del inicio están deslizadas, bajar el dedo las devuelve: no es «jalar para sincronizar»
      if ((objetivo?.closest('.fr-pila')?.scrollTop ?? 0) > 0) return
      e.y0 = ev.touches[0].clientY
      e.activo = true
    }
    const alMover = (ev: TouchEvent) => {
      if (!e.activo) return
      const dy = ev.touches[0].clientY - e.y0
      if (dy <= 0 || window.scrollY > 0) {
        if (e.jalon) { e.jalon = 0; setJalon(0) }
        return
      }
      e.jalon = Math.min(dy * 0.5, 96)
      setJalon(e.jalon)
    }
    const alSoltar = () => {
      if (!e.activo) return
      e.activo = false
      const disparar = e.jalon >= UMBRAL
      e.jalon = 0
      setJalon(0)
      if (!disparar) return
      navigator.vibrate?.(15)
      e.cargando = true
      setCargando(true)
      void api.enviarPendientes().catch(() => {})
        .then(() => api.recargar(true))
        .catch(() => {})
        .finally(() => { e.cargando = false; setCargando(false) })
    }
    document.addEventListener('touchstart', alEmpezar, { passive: true })
    document.addEventListener('touchmove', alMover, { passive: true })
    document.addEventListener('touchend', alSoltar, { passive: true })
    document.addEventListener('touchcancel', alSoltar, { passive: true })
    return () => {
      document.removeEventListener('touchstart', alEmpezar)
      document.removeEventListener('touchmove', alMover)
      document.removeEventListener('touchend', alSoltar)
      document.removeEventListener('touchcancel', alSoltar)
    }
  }, [])

  const visible = jalon > 4 || cargando
  if (!visible) return null
  const avance = Math.min(jalon / UMBRAL, 1)
  return (
    <div className={`ptr${cargando ? ' cargando' : ''}`} aria-hidden="true">
      <div className="ptr-bola" style={{ transform: `translateY(${cargando ? 62 : jalon}px)`, opacity: cargando ? 1 : Math.max(avance, .25) }}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={cargando ? undefined : { transform: `rotate(${avance * 270}deg)` }}>
          <path d="M20 12a8 8 0 1 1-2.4-5.7" /><path d="M20 4v4.5h-4.5" />
        </svg>
      </div>
    </div>
  )
}

export function Deslizable({ children, alQuitar, texto = 'Quitar' }: { children: ReactNode; alQuitar: () => void; texto?: string }) {
  const fila = useRef<HTMLDivElement>(null)
  const caja = useRef<HTMLLIElement>(null)
  const e = useRef({ x0: 0, y0: 0, dx: 0, activo: false, horizontal: false })

  const aplicar = (dx: number, suelta: boolean) => {
    const f = fila.current
    if (!f) return
    f.classList.toggle('suelta', suelta)
    f.style.transform = dx ? `translateX(${dx}px)` : ''
    caja.current?.classList.toggle('activo', dx < -8)
  }

  return (
    <li
      ref={caja}
      className="desliza"
      onTouchStart={(ev) => {
        if ((ev.target as HTMLElement).closest('input, button, a, [role="button"]') && ev.touches.length !== 1) return
        e.current = { x0: ev.touches[0].clientX, y0: ev.touches[0].clientY, dx: 0, activo: true, horizontal: false }
      }}
      onTouchMove={(ev) => {
        const s = e.current
        if (!s.activo) return
        const dx = ev.touches[0].clientX - s.x0
        const dy = ev.touches[0].clientY - s.y0
        if (!s.horizontal) {
          if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { s.activo = false; return }
          if (Math.abs(dx) > 12) s.horizontal = true
          else return
        }
        s.dx = Math.min(0, dx)
        aplicar(s.dx, false)
      }}
      onTouchEnd={() => {
        const s = e.current
        if (!s.activo || !s.horizontal) { s.activo = false; return }
        s.activo = false
        if (s.dx < -96) {
          navigator.vibrate?.(15)
          aplicar(-window.innerWidth, true)
          window.setTimeout(alQuitar, 120)
        } else aplicar(0, true)
      }}
      onTouchCancel={() => { e.current.activo = false; aplicar(0, true) }}
    >
      <div className="desliza-fondo" aria-hidden="true">{texto}</div>
      <div ref={fila} className="desliza-fila">{children}</div>
    </li>
  )
}

/** Fila de dos sentidos: hacia la derecha se elimina y hacia la izquierda se abre para editar. */
export function DeslizarDoble({ children, alEliminar, alEditar, apagado = false }: {
  children: ReactNode
  alEliminar: () => void
  alEditar: () => void
  apagado?: boolean
}) {
  const fila = useRef<HTMLDivElement>(null)
  const caja = useRef<HTMLLIElement>(null)
  const e = useRef({ x0: 0, y0: 0, dx: 0, activo: false, horizontal: false })

  const aplicar = (dx: number, suelta: boolean) => {
    const f = fila.current
    if (!f) return
    f.classList.toggle('suelta', suelta)
    f.style.transform = dx ? `translateX(${dx}px)` : ''
    caja.current?.classList.toggle('a-eliminar', dx > 8)
    caja.current?.classList.toggle('a-editar', dx < -8)
  }

  return (
    <li
      ref={caja}
      className="desliza doble"
      data-no-jalar
      onTouchStart={(ev) => {
        e.current = { x0: ev.touches[0].clientX, y0: ev.touches[0].clientY, dx: 0, activo: !apagado && ev.touches.length === 1, horizontal: false }
      }}
      onTouchMove={(ev) => {
        const s = e.current
        if (!s.activo) return
        const dx = ev.touches[0].clientX - s.x0
        const dy = ev.touches[0].clientY - s.y0
        if (!s.horizontal) {
          if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { s.activo = false; return }
          if (Math.abs(dx) > 12) s.horizontal = true
          else return
        }
        s.dx = dx
        aplicar(dx, false)
      }}
      onTouchEnd={() => {
        const s = e.current
        const valido = s.activo && s.horizontal
        s.activo = false
        if (!valido) return
        if (s.dx > 96) {
          navigator.vibrate?.(15)
          aplicar(window.innerWidth, true)
          window.setTimeout(alEliminar, 120)
          return
        }
        aplicar(0, true)
        if (s.dx < -96) {
          navigator.vibrate?.(15)
          alEditar()
        }
      }}
      onTouchCancel={() => { e.current.activo = false; aplicar(0, true) }}
    >
      <div className="desliza-fondo eliminar" aria-hidden="true">Eliminar</div>
      <div className="desliza-fondo editar" aria-hidden="true">Editar</div>
      <div ref={fila} className="desliza-fila">{children}</div>
    </li>
  )
}
