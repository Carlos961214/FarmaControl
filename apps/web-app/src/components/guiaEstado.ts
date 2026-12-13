const CLAVE = 'farmacontrol.guia.'

export function guiaVista(uid: string): boolean {
  try { return localStorage.getItem(CLAVE + uid) === '1' } catch { return true }
}
export function marcarVista(uid: string) {
  try { localStorage.setItem(CLAVE + uid, '1') } catch { /* sin almacenamiento */ }
}

export const EVENTO_TUTORIAL = 'farmacontrol:tutorial'

/** Abre el tutorial desde cualquier pantalla (lo escucha el componente Tutorial, que se carga aparte). */
export function abrirTutorial() {
  window.dispatchEvent(new Event(EVENTO_TUTORIAL))
}
