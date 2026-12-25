// Ventana de progreso: tapa la pantalla mientras se genera un archivo, para que no se pida dos veces.
import { createPortal } from 'react-dom'
import { IcDescargar } from './iconos'

export default function Progreso({ titulo, paso, porciento }: { titulo: string; paso: string; porciento: number }) {
  return createPortal(
    <div className="centro-velo">
      <div className="centro info" role="dialog" aria-modal="true" aria-label={titulo}>
        <i aria-hidden="true"><IcDescargar size={26} /></i>
        <p>{titulo}</p>
        <div className="prog" role="progressbar" aria-label={titulo} aria-valuemin={0} aria-valuemax={100} aria-valuenow={porciento}>
          <span style={{ width: `${porciento}%` }} />
        </div>
        <small className="prog-paso" role="status">{paso} · {porciento} %</small>
      </div>
    </div>,
    document.body,
  )
}
