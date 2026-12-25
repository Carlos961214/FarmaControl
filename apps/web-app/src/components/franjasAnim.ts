// Animaciones del inicio en franjas. La «capa» vive en el body para sobrevivir al cambio de pantalla:
// al entrar, la tarjeta crece hasta llenarla; al volver, se encoge de nuevo hasta la tarjeta de donde se salió.
const CURVA = 'cubic-bezier(.7,0,.2,1)'
const LLENA = 'inset(0px 0px 0px 0px round 0px)'

/** De dónde se entró en cada vista, para saber a qué tarjeta volver. */
const camino: { vista: string; id: string }[] = []
let ocupado = false

const quieto = () => !Element.prototype.animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches

const recorte = (el: Element) => {
  const r = el.getBoundingClientRect()
  return `inset(${r.top}px ${window.innerWidth - r.right}px ${window.innerHeight - r.bottom}px ${r.left}px round 26px)`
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
  capa.animate([{ clipPath: recorte(tarjeta) }, { clipPath: LLENA }], { duration: 300, easing: CURVA, fill: 'both' })
  centro.animate([{ opacity: 0, transform: 'scale(.7)' }, { opacity: 1, transform: 'none' }], { duration: 240, delay: 80, fill: 'backwards' })
  window.setTimeout(() => {
    ir()
    // Un momento para que la pantalla nueva se pinte debajo antes de destaparla
    window.setTimeout(() => {
      capa.style.pointerEvents = 'none'
      capa.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, fill: 'both' })
      retirar(capa, 190)
    }, 90)
  }, 310)
}

/** Las tarjetas suben una tras otra desde abajo. */
function cascada(pila: HTMLElement) {
  const alto = window.innerHeight
  Array.from(pila.children).forEach((t, n) => {
    t.animate([{ transform: `translateY(${alto}px)` }, { transform: 'none' }], { duration: 400, delay: n * 38, easing: 'cubic-bezier(.2,.85,.25,1.04)', fill: 'backwards' })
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
  const a = capa.animate([{ clipPath: LLENA }, { clipPath: recorte(tarjeta) }], { duration: 320, easing: CURVA, fill: 'both' })
  centro.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: 'both' })
  a.onfinish = () => capa.remove()
  window.setTimeout(() => capa.remove(), 500)
}

/** Las tarjetas bajan antes de salir de una sección (flecha de la pantalla). */
export function salir(pila: HTMLElement, ir: () => void) {
  if (ocupado) return
  if (quieto()) return ir()
  ocupado = true
  const alto = window.innerHeight
  const hijas = Array.from(pila.children)
  const animaciones = hijas.map((t, n) => t.animate([{ transform: 'none' }, { transform: `translateY(${alto}px)` }], { duration: 190, delay: (hijas.length - 1 - n) * 20, easing: 'ease-in', fill: 'forwards' }))
  window.setTimeout(() => {
    ocupado = false
    ir()
    window.setTimeout(() => animaciones.forEach((a) => a.cancel()), 60)
  }, 190 + (hijas.length - 1) * 20)
}
