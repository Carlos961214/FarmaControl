const CLAVE = 'farmacontrol.guia.'

export function guiaVista(uid: string): boolean {
  try { return localStorage.getItem(CLAVE + uid) === '1' } catch { return true }
}
export function marcarVista(uid: string) {
  try { localStorage.setItem(CLAVE + uid, '1') } catch { /* sin almacenamiento */ }
}
