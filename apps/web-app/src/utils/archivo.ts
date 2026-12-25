/** El celular deja compartir archivos (Drive, WhatsApp, imprimir) sin pasar por las descargas del navegador. */
export const sePuedeCompartir = (f: File) => !!navigator.canShare?.({ files: [f] })

export async function compartir(f: File) {
  try {
    await navigator.share({ files: [f], title: f.name })
  } catch (e) {
    // Cerrar la hoja de compartir no es un error
    if ((e as Error).name !== 'AbortError') throw e
  }
}

export function guardar(f: File) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(f)
  a.download = f.name
  a.click()
  window.setTimeout(() => URL.revokeObjectURL(a.href), 30_000)
}
