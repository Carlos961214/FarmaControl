// Muestra un PDF dentro de la app, sin descargarlo. Un toque acerca la hoja y otro la vuelve a ajustar.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { GlobalWorkerOptions, getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import worker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'
import { useAtras } from '../utils/atras'

GlobalWorkerOptions.workerSrc = worker

export default function VisorPdf({ archivo, accion, onAccion, onCerrar, titulo = 'Planilla' }: { archivo: File; accion: string; onAccion: () => void; onCerrar: () => void; titulo?: string }) {
  const hojas = useRef<HTMLDivElement>(null)
  const [cerca, setCerca] = useState(false)
  const [estado, setEstado] = useState<'cargando' | 'listo' | 'mal'>('cargando')
  useAtras(true, onCerrar)

  useEffect(() => {
    let vigente = true
    const destino = hojas.current
    let tarea: ReturnType<typeof getDocument> | undefined
    void (async () => {
      try {
        tarea = getDocument({ data: new Uint8Array(await archivo.arrayBuffer()) })
        const pdf = await tarea.promise
        for (let n = 1; n <= pdf.numPages && vigente; n++) {
          const hoja = await pdf.getPage(n)
          // Suficiente resolución para leer la cuadrícula al acercar
          const vista = hoja.getViewport({ scale: 2000 / hoja.getViewport({ scale: 1 }).width })
          const lienzo = document.createElement('canvas')
          lienzo.width = vista.width
          lienzo.height = vista.height
          lienzo.setAttribute('aria-label', `Hoja ${n} de ${pdf.numPages}`)
          await hoja.render({ canvas: lienzo, viewport: vista }).promise
          if (vigente) { destino?.appendChild(lienzo); setEstado('listo') }
        }
      } catch {
        if (vigente) setEstado('mal')
      }
    })()
    return () => { vigente = false; destino?.replaceChildren(); void tarea?.destroy() }
  }, [archivo])

  return createPortal(
    <div className="visor" role="dialog" aria-modal="true" aria-label={archivo.name}>
      <header>
        <button type="button" onClick={onCerrar}>Cerrar</button>
        <b>{titulo}</b>
        <button type="button" onClick={onAccion}>{accion}</button>
      </header>
      <div className="visor-cuerpo">
        {estado !== 'listo' && <p role="status">{estado === 'mal' ? `No se pudo mostrar aquí. Usa «${accion}».` : 'Abriendo…'}</p>}
        <div ref={hojas} className={`visor-hojas${cerca ? ' cerca' : ''}`} onClick={() => setCerca((v) => !v)} />
      </div>
    </div>,
    document.body,
  )
}
