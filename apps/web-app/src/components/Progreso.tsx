// Ventana de progreso: tapa la pantalla mientras se genera un archivo, para que no se pida dos veces.
// Al terminar, `children` pone ahí mismo lo que se puede hacer con él.
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { IcChequeo, IcDescargar } from './iconos'

export default function Progreso({ titulo, paso, porciento, children }: { titulo: string; paso: string; porciento: number; children?: ReactNode }) {
  return createPortal(
    <div className="centro-velo">
      <div className={`centro ${children ? 'ok' : 'info'}`} role="dialog" aria-modal="true" aria-label={titulo}>
        <i aria-hidden="true">{children ? <IcChequeo size={26} /> : <IcDescargar size={26} />}</i>
        <p>{titulo}</p>
        {children ?? (
          <>
            <div className="prog" role="progressbar" aria-label={titulo} aria-valuemin={0} aria-valuemax={100} aria-valuenow={porciento}>
              <span style={{ width: `${porciento}%` }} />
            </div>
            <small className="prog-paso" role="status">{paso} · {porciento} %</small>
          </>
        )}
      </div>
    </div>,
    document.body,
  )
}
