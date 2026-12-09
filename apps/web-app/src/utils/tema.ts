// Tema claro u oscuro. «auto» sigue al teléfono. Se aplica con data-tema en <html> y el tema de MUI.
import { useSyncExternalStore } from 'react'

export type ModoTema = 'auto' | 'claro' | 'oscuro'
const CLAVE = 'farmacontrol.tema'
const oyentes = new Set<() => void>()

export function modoGuardado(): ModoTema {
  try {
    const v = localStorage.getItem(CLAVE)
    return v === 'claro' || v === 'oscuro' ? v : 'auto'
  } catch {
    return 'auto'
  }
}

const sistemaOscuro = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches

export function esOscuro(modo: ModoTema = modoGuardado()): boolean {
  return modo === 'oscuro' || (modo === 'auto' && sistemaOscuro())
}

function aplicar() {
  const oscuro = esOscuro()
  document.documentElement.dataset.tema = oscuro ? 'oscuro' : 'claro'
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', oscuro ? '#1C1B19' : '#F7F6F2')
}

export function fijarTema(modo: ModoTema) {
  try { localStorage.setItem(CLAVE, modo) } catch { /* sin almacenamiento */ }
  aplicar()
  oyentes.forEach((o) => o())
}

export function instalarTema() {
  aplicar()
  window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (modoGuardado() === 'auto') { aplicar(); oyentes.forEach((o) => o()) }
  })
}

export function useOscuro(): boolean {
  return useSyncExternalStore(
    (o) => { oyentes.add(o); return () => oyentes.delete(o) },
    () => esOscuro(),
  )
}
