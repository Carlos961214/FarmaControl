// Mide en el propio teléfono dónde se va el tiempo: interacciones lentas, cuadros largos (con el script responsable)
// y duración de cada llamada al servidor. Todo queda en memoria y solo se ve en la pantalla «Diagnóstico de velocidad».
import { useSyncExternalStore } from 'react'

export interface Interaccion { cuando: number; tipo: string; objetivo: string; total: number; espera: number; proceso: number; dibujo: number; ruta: string }
export interface Cuadro { cuando: number; duracion: number; bloqueo: number; ruta: string; scripts: { origen: string; funcion: string; ms: number; tipo: string }[] }
export interface Llamada { cuando: number; metodo: string; ruta: string; ms: number; estado: number; kb: number }

const MAX = 40
const datos = { interacciones: [] as Interaccion[], cuadros: [] as Cuadro[], llamadas: [] as Llamada[], arranque: {} as Record<string, number> }
let version = 0
const oyentes = new Set<() => void>()
const avisar = () => { version++; oyentes.forEach((f) => f()) }
const meter = <T,>(lista: T[], x: T) => { lista.unshift(x); if (lista.length > MAX) lista.pop() }
const ruta = () => (typeof location === 'undefined' ? '' : location.pathname)

function descripcion(el: unknown): string {
  const e = el as Element | null
  if (!e || !('tagName' in e)) return '?'
  const t = e.tagName.toLowerCase()
  const c = typeof e.className === 'string' ? e.className.trim().split(/\s+/).filter((x) => !x.startsWith('css-')).slice(0, 2).join('.') : ''
  const txt = (e.textContent ?? '').trim().slice(0, 24)
  return `${t}${c ? '.' + c : ''}${txt ? ` «${txt}»` : ''}`
}

export function registrarLlamada(metodo: string, path: string, ms: number, estado: number, bytes: number) {
  meter(datos.llamadas, { cuando: Date.now(), metodo, ruta: path.split('?')[0], ms: Math.round(ms), estado, kb: Math.round(bytes / 102.4) / 10 })
  avisar()
}

let iniciado = false
export function iniciarDiagnostico() {
  if (iniciado || typeof PerformanceObserver === 'undefined') return
  iniciado = true
  const observar = (type: string, fn: (e: PerformanceEntry[]) => void, extra: Record<string, unknown> = {}) => {
    try { new PerformanceObserver((l) => fn(l.getEntries())).observe({ type, buffered: true, ...extra } as PerformanceObserverInit) } catch { /* el navegador no lo ofrece */ }
  }
  observar('paint', (es) => { for (const e of es) datos.arranque[e.name === 'first-contentful-paint' ? 'Primer contenido' : e.name] = Math.round(e.startTime) })
  observar('largest-contentful-paint', (es) => { const e = es[es.length - 1]; if (e) datos.arranque['Contenido principal'] = Math.round(e.startTime) })
  observar('navigation', (es) => { const n = es[0] as PerformanceNavigationTiming | undefined; if (n) { datos.arranque['Respuesta del servidor web'] = Math.round(n.responseStart); datos.arranque['App lista (DOM)'] = Math.round(n.domContentLoadedEventEnd) } })
  observar('event', (es) => {
    for (const e of es as (PerformanceEventTiming & { interactionId?: number })[]) {
      if (!e.interactionId || e.duration < 64) continue
      meter(datos.interacciones, {
        cuando: Date.now(), tipo: e.name, objetivo: descripcion(e.target), total: Math.round(e.duration),
        espera: Math.round(e.processingStart - e.startTime), proceso: Math.round(e.processingEnd - e.processingStart),
        dibujo: Math.round(e.startTime + e.duration - e.processingEnd), ruta: ruta(),
      })
    }
    avisar()
  }, { durationThreshold: 64 })
  observar('long-animation-frame', (es) => {
    for (const e of es as (PerformanceEntry & { blockingDuration?: number; scripts?: { sourceURL: string; sourceFunctionName: string; duration: number; invoker: string }[] })[]) {
      if (e.duration < 80) continue
      meter(datos.cuadros, {
        cuando: Date.now(), duracion: Math.round(e.duration), bloqueo: Math.round(e.blockingDuration ?? 0), ruta: ruta(),
        scripts: [...(e.scripts ?? [])].sort((a, b) => b.duration - a.duration).slice(0, 3).map((s) => ({
          origen: (s.sourceURL || '').split('/').pop() || '(inline)', funcion: s.sourceFunctionName || '(anónima)', ms: Math.round(s.duration), tipo: s.invoker || '',
        })),
      })
    }
    avisar()
  })
}

export function limpiarDiagnostico() {
  datos.interacciones.length = 0; datos.cuadros.length = 0; datos.llamadas.length = 0
  avisar()
}

export function useDiagnostico() {
  useSyncExternalStore((f) => { oyentes.add(f); return () => { oyentes.delete(f) } }, () => version)
  return datos
}
