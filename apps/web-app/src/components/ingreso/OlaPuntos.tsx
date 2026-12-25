import { useEffect, useRef } from 'react'

const PASO = 13 // distancia entre puntos
const ALTURA = 8 // cuánto sube y baja la ola, en px

/** Opacidad según la altura (0 arriba, 1 abajo): plena arriba y desvanecida hacia el formulario. */
const desvanecer = (f: number) => (f < 0.38 ? 1 - (f / 0.38) * 0.4 : f < 0.74 ? 0.6 * (1 - (f - 0.38) / 0.36) : 0)

/**
 * Trama de puntos del ingreso con una ola que la recorre. Se dibuja en un lienzo (una sola capa, sin tocar
 * el DOM en cada cuadro), a 30 cuadros por segundo; se detiene con la app en segundo plano y queda
 * quieta si el teléfono pide reducir el movimiento.
 */
export default function OlaPuntos() {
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
      const t = ms / 1000
      ctx.clearRect(0, 0, ancho, alto)
      for (let y = PASO / 2; y < alto; y += PASO) {
        const base = desvanecer(y / alto)
        if (base <= 0.02) break
        ctx.globalAlpha = 0.3 * base
        ctx.beginPath()
        for (let x = (ancho % PASO) / 2; x <= ancho; x += PASO) {
          const onda = quieto ? 0 : Math.sin(x * 0.028 + y * 0.022 - t * 1.7)
          // En la cresta el punto sube y crece: se ve más brillante sin cambiar de color
          const cresta = Math.max(0, onda)
          const r = 0.85 + cresta * cresta * 1.75
          const cy = y - onda * ALTURA
          ctx.moveTo(x + r, cy)
          ctx.arc(x, cy, r, 0, Math.PI * 2)
        }
        ctx.fill()
      }
    }

    const ajustar = () => {
      const escala = Math.min(window.devicePixelRatio || 1, 2)
      ancho = lienzo.clientWidth
      alto = lienzo.clientHeight
      lienzo.width = Math.round(ancho * escala)
      lienzo.height = Math.round(alto * escala)
      ctx.setTransform(escala, 0, 0, escala, 0, 0)
      ctx.fillStyle = '#fff'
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
  }, [])

  return <canvas ref={ref} aria-hidden="true" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />
}
