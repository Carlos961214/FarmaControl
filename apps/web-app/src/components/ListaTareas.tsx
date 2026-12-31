import { Link } from 'react-router-dom'
import { Foto } from './Recepcion'
import { Tag, Vacio } from './ui'
import { IcCampana } from './iconos'
import type { Tarea } from '../utils/useTareas'

export function ListaTareas({ tareas }: { tareas: Tarea[] }) {
  return tareas.length === 0 ? <Vacio>Todo al día, no hay nada pendiente.</Vacio> : (
    <ul className="filas">
      {tareas.map((t) => (
        <li key={t.clave}>
          {t.producto ? <Foto p={t.producto} /> : t.aviso ? <span className="filas-ico"><IcCampana size={22} /></span> : <span className="filas-ico"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><path d="M10 14.5V5a2 2 0 0 1 4 0v9.500a4 4 0 1 1-4 0z" /></svg></span>}
          <div className="filas-tx">
            <b>{t.titulo}</b>
            <small>{t.detalle}</small>
            {t.extra}
            {t.atraso > 0 && <Tag tono="wa">Atrasado {t.atraso} {t.atraso === 1 ? 'día' : 'días'}</Tag>}
          </div>
          {t.accion && (t.accion.ruta
            ? <Link className="b s" to={t.accion.ruta}>{t.accion.texto}</Link>
            : <button type="button" className="b s" onClick={t.accion.onClick}>{t.accion.texto}</button>)}
        </li>
      ))}
    </ul>
  )
}
