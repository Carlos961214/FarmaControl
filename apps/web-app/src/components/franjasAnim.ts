// Animaciones del inicio en franjas. La «capa» vive en el body para sobrevivir al cambio de pantalla:
// al entrar, la tarjeta crece hasta llenarla; al volver, se encoge de nuevo hasta la tarjeta de donde se salió.
// Solo se anima «transform» y «opacity»: las mueve la tarjeta gráfica, así no se traban mientras se pinta la pantalla.
const CURVA = 'cubic-bezier(.3,.7,.2,1)'
const LLENA = 'none'

/** De dónde se entró en cada vista, para saber a qué tarjeta volver. */
const camino: { vista: string; id: string }[] = []
let ocupado = false

const quieto = () => !Element.prototype.animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** La capa, a pantalla completa, reducida hasta coincidir con la tarjeta. */
const sobre = (el: Element) => {
  const r = el.getBoundingClientRect()
  return `translate(${r.left}px, ${r.top}px) scale(${r.width / window.innerWidth}, ${r.height / window.innerHeight})`
}

function crearCapa(tarjeta: HTMLElement) {
  const capa = document.createElement('div')
  capa.className = tarjeta.classList.contains('claro') ? 'fr-capa claro' : 'fr-capa'
  capa.style.background = tarjeta.style.background
  capa.setAttribute('aria-hidden', 'true')
  const centro = document.createElement('div')
  const icono = tarjeta.querySelector('svg')
  if (icono) centro.append(icono.cloneNode(true))
  centro.append(tarjeta.querySelector('b')?.textContent ?? '')
  capa.append(centro)
  document.body.append(capa)
  return { capa, centro }
}

/** La capa se quita pase lo que pase: una animación interrumpida no puede dejar la app tapada. */
function retirar(capa: HTMLElement, ms: number) {
  window.setTimeout(() => { capa.remove(); ocupado = false }, ms)
}

export function entrar(tarjeta: HTMLElement, vista: string, id: string, ir: () => void) {
  if (ocupado) return
  camino.push({ vista, id })
  if (quieto()) return ir()
  ocupado = true
  const { capa, centro } = crearCapa(tarjeta)
  capa.animate([{ transform: sobre(tarjeta) }, { transform: LLENA }], { duration: 180, easing: CURVA, fill: 'both' })
  centro.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 100, delay: 80, fill: 'both' })
  // La pantalla se abre enseguida, debajo de la capa que crece: no se espera a que termine la animación
  requestAnimationFrame(() => requestAnimationFrame(() => {
    ir()
    window.setTimeout(() => {
      capa.style.pointerEvents = 'none'
      capa.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 110, fill: 'both' })
      retirar(capa, 120)
    }, 170)
  }))
}

/** Las tarjetas suben una tras otra desde abajo. */
function cascada(pila: HTMLElement) {
  const alto = window.innerHeight
  Array.from(pila.children).forEach((t, n) => {
    t.animate([{ transform: `translateY(${alto}px)` }, { transform: 'none' }], { duration: 260, delay: n * 18, easing: 'cubic-bezier(.2,.85,.25,1.03)', fill: 'backwards' })
  })
}

/** Se llama al mostrar una vista: si se viene de vuelta, encoge la capa hasta la tarjeta; si no, hace la cascada. */
export function mostrar(pila: HTMLElement, vista: string) {
  // En computador las franjas no se ven
  if (!pila.getClientRects().length) return
  let i = camino.length - 1
  while (i >= 0 && camino[i].vista !== vista) i--
  const desde = i >= 0 ? camino[i].id : null
  if (i >= 0) camino.length = i
  if (quieto()) return
  const tarjeta = desde ? pila.querySelector<HTMLElement>(`[data-id="${desde}"]`) : null
  if (!tarjeta) return cascada(pila)
  document.querySelectorAll('.fr-capa').forEach((c) => c.remove())
  const { capa, centro } = crearCapa(tarjeta)
  capa.style.pointerEvents = 'none'
  const a = capa.animate([{ transform: LLENA, opacity: 1 }, { opacity: 1, offset: 0.6 }, { transform: sobre(tarjeta), opacity: 0 }], { duration: 210, easing: CURVA, fill: 'both' })
  centro.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 90, fill: 'both' })
  a.onfinish = () => capa.remove()
  window.setTimeout(() => capa.remove(), 350)
}

/** Las tarjetas bajan antes de salir de una sección (flecha de la pantalla). */
export function salir(pila: HTMLElement, ir: () => void) {
  if (ocupado) return
  if (quieto()) return ir()
  ocupado = true
  const alto = window.innerHeight
  const hijas = Array.from(pila.children)
  const animaciones = hijas.map((t, n) => t.animate([{ transform: 'none' }, { transform: `translateY(${alto}px)` }], { duration: 120, delay: (hijas.length - 1 - n) * 10, easing: 'ease-in', fill: 'forwards' }))
  window.setTimeout(() => {
    ocupado = false
    ir()
    window.setTimeout(() => animaciones.forEach((a) => a.cancel()), 60)
  }, 120 + (hijas.length - 1) * 10)
}
