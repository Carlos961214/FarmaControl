// La app se comporta como una app nativa: no se selecciona texto al mantener presionado (así no salen la barra
// de «Copiar / Traducir» ni la tira de Google «Presiona para ver resultados»). Solo se conserva en los campos de
// escritura. Para lo que sí conviene copiar (lotes, EAN, registro INVIMA) basta mantener presionado: se copia
// directo y aparece un aviso propio. Lo mismo con cualquier otro texto corto.
import { haptica } from './haptica'

let aviso: HTMLDivElement | null = null
let animacion: Animation | null = null

function mostrar(texto: string) {
  if (!aviso) {
    aviso = document.createElement('div')
    aviso.setAttribute('aria-live', 'polite')
    aviso.className = 'aviso-copiado'
    document.body.appendChild(aviso)
  }
  aviso.textContent = texto
  // La salida va en la propia animación (no en un temporizador): el aviso siempre termina oculto
  animacion?.cancel()
  animacion = aviso.animate(
    [
      { opacity: 0, transform: 'translateY(10px)' },
      { opacity: 1, transform: 'none', offset: 0.1 },
      { opacity: 1, transform: 'none', offset: 0.85 },
      { opacity: 0, transform: 'translateY(4px)' },
    ],
    { duration: 1500, easing: 'ease-out' },
  )
}

async function copiar(texto: string) {
  try {
    await navigator.clipboard.writeText(texto)
  } catch {
    // Respaldo para navegadores sin permiso de portapapeles
    const t = document.createElement('textarea')
    t.value = texto
    t.style.cssText = 'position:fixed;opacity:0;pointer-events:none'
    document.body.appendChild(t)
    t.select()
    try { document.execCommand('copy') } finally { t.remove() }
  }
  haptica.exito()
  mostrar(`Copiado: ${texto.length > 28 ? `${texto.slice(0, 28)}…` : texto}`)
}

export function instalarSeleccion() {
  if (typeof document === 'undefined') return
  // Mantener presionada una tarjeta/enlace no debe arrastrarla (aparecía una sombra gris fija)
  document.addEventListener('dragstart', (e) => e.preventDefault())
  document.addEventListener('contextmenu', (e) => {
    const el = e.target
    if (!(el instanceof Element)) return
    // En campos de escritura se deja el comportamiento normal (pegar, seleccionar)
    if (el.closest('input, textarea, [contenteditable="true"]')) return
    e.preventDefault()
    const copiable = el.closest<HTMLElement>('[data-copiar], .mono')
    let texto = copiable?.getAttribute('data-copiar') ?? copiable?.textContent?.trim()
    if (!texto) {
      // Cualquier otro texto: se copia el bloque más pequeño que lo contiene (sin pasarse a contenedores enormes)
      let nodo: Element | null = el
      while (nodo && nodo !== document.body) {
        const t = nodo.textContent?.trim() ?? ''
        if (t && t.length <= 200 && nodo.children.length <= 3) { texto = t; break }
        if (t.length > 200) break
        nodo = nodo.parentElement
      }
    }
    if (texto) void copiar(texto)
  })
}
