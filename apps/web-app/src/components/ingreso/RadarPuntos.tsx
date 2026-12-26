import { useEffect, useRef } from 'react'

const PASO = 13 // distancia entre puntos
const VUELTA = Math.PI * 2
const GIRO = VUELTA / 6 // una vuelta cada 6 s
const MARGEN = 28 // alrededor de los textos la luz se suaviza en este ancho
const TONOS = 16 // niveles de opacidad: los puntos del mismo nivel se pintan de una sola vez

/** Opacidad según la altura (0 arriba, 1 abajo): plena en la mitad de arriba y desvanecida hacia el formulario. */
const desvanecer = (f: number) => (f < 0.5 ? 1 : Math.max(0, 1 - (f - 0.5) / 0.5))

/**
 * Trama de puntos del ingreso con un haz de radar que gira alrededor del logo y los va encendiendo.
 * Se dibuja en un lienzo (una sola capa, sin tocar el DOM en cada cuadro), a 30 cuadros por segundo;
 * se detiene con la app en segundo plano y queda quieta si el teléfono pide reducir el movimiento.
 */
export default function RadarPuntos({ centro, textos }: { /** Selector del logo alrededor del cual gira. */ centro: string; /** Selectores de los textos detrás de los cuales se suaviza. */ textos: string }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const lienzo = ref.current
    const ctx = lienzo?.getContext('2d')
    if (!lienzo || !ctx) return
    const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let ancho = 0
    let alto = 0
    let cuadro = 0
    let ultimo = 0

    const dibujar = (ms: number) => {
      // El centro del radar sigue al logo, que se mueve cuando aparece un aviso o sale el teclado
      const logo = document.querySelector(centro)?.getBoundingClientRect()
      const marco = lienzo.getBoundingClientRect()
      const cx = logo ? logo.left - marco.left + logo.width / 2 : ancho / 2
      const cy = logo ? logo.top - marco.top + logo.height / 2 : alto * 0.22
      const haz = ((ms / 1000) * GIRO) % VUELTA
      const zonas = [...document.querySelectorAll(textos)].map((e) => e.getBoundingClientRect())
      const fin = alto * 0.76
      // [apagados (blancos), encendidos (turquesa)] por nivel de opacidad
      const trazos = [new Map<number, Path2D>(), new Map<number, Path2D>()]

      for (let y = PASO / 2; y < fin; y += PASO) {
        const base = desvanecer(y / fin)
        for (let x = (ancho % PASO) / 2; x <= ancho; x += PASO) {
          let luz = 0
          if (!quieto) {
            const atras = (haz - Math.atan2(y - cy, x - cx) + VUELTA * 2) % VUELTA // cuánto hace que pasó el haz
            luz = Math.exp(-atras / 0.7) * Math.max(0.15, 1 - Math.hypot(x - cx, y - cy) / 480)
          }
          // 0 encima de un texto, 1 lejos de él
          let libre = 1
          for (const z of zonas) {
            const dx = Math.max(z.left - marco.left - x, 0, x - (z.right - marco.left))
            const dy = Math.max(z.top - marco.top - y, 0, y - (z.bottom - marco.top))
            libre = Math.min(libre, Math.hypot(dx, dy) / MARGEN)
          }
          luz *= 0.15 + 0.85 * libre
          const tono = Math.round(base * (0.17 * (0.5 + 0.5 * libre) + 0.83 * luz) * TONOS)
          if (!tono) continue
          const grupo = trazos[luz > 0.25 ? 1 : 0]
          let trazo = grupo.get(tono)
          if (!trazo) grupo.set(tono, (trazo = new Path2D()))
          const r = 0.9 + luz * 1.5
          trazo.moveTo(x + r, y)
          trazo.arc(x, y, r, 0, VUELTA)
        }
      }

      ctx.clearRect(0, 0, ancho, alto)
      trazos.forEach((grupo, encendido) => {
        ctx.fillStyle = encendido ? '#B8F6F0' : '#fff'
        grupo.forEach((trazo, tono) => {
          ctx.globalAlpha = tono / TONOS
          ctx.fill(trazo)
        })
      })
    }

    const ajustar = () => {
      const escala = Math.min(window.devicePixelRatio || 1, 2)
      ancho = lienzo.clientWidth
      alto = lienzo.clientHeight
      lienzo.width = Math.round(ancho * escala)
      lienzo.height = Math.round(alto * escala)
      ctx.setTransform(escala, 0, 0, escala, 0, 0)
      dibujar(performance.now())
    }

    const andar = (ms: number) => {
      cuadro = requestAnimationFrame(andar)
      // En el computador el lienzo está oculto (ancho 0): no hay nada que dibujar
      if (!ancho || ms - ultimo < 32) return
      ultimo = ms
      dibujar(ms)
    }

    const tamano = new ResizeObserver(ajustar)
    tamano.observe(lienzo)
    if (!quieto) cuadro = requestAnimationFrame(andar) // requestAnimationFrame ya se pausa en segundo plano
    return () => {
      tamano.disconnect()
      cancelAnimationFrame(cuadro)
    }
  }, [centro, textos])

  return <canvas ref={ref} aria-hidden="true" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />
}
