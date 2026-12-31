import { useState } from 'react'
import { crearSede, editarSede, type Sede } from '../api/sedes'
import type { ApiError } from '../api/types'
import { Tarjeta } from './diseno'
import { apilar } from './pila'

/** Crear, renombrar y apagar sedes. */
export function SedesAdmin({ sedes, alCambiar }: { sedes: Sede[]; alCambiar: (s: Sede[]) => void }) {
  const [nueva, setNueva] = useState('')
  const [ocupado, setOcupado] = useState(false)

  const guardar = async (accion: () => Promise<Sede[]>, hecho?: () => void) => {
    setOcupado(true)
    try {
      alCambiar(await accion())
      hecho?.()
    } catch (e) {
      apilar((e as ApiError).message, { tono: 'mal' })
    } finally {
      setOcupado(false)
    }
  }

  return (
    <Tarjeta className="d-640">
      <ul className="d-equipo">
        {sedes.map((s) => (
          <li key={s.id}>
            <label className="d-campo sede-nombre">
              <span className="d-gris">{s.activa ? `${s.usuarios.length} ${s.usuarios.length === 1 ? 'persona' : 'personas'}` : 'Desactivada'}</span>
              <input
                key={s.nombre}
                type="text"
                maxLength={60}
                defaultValue={s.nombre}
                aria-label={`Nombre de la sede ${s.nombre}`}
                onBlur={(e) => {
                  const campo = e.target
                  const nombre = campo.value.trim()
                  if (nombre !== s.nombre) void guardar(() => editarSede(s.id, { nombre })).finally(() => { campo.value = nombre || s.nombre })
                }}
              />
            </label>
            <button type="button" role="switch" aria-checked={s.activa} aria-label={`Sede activa: ${s.nombre}`} className="d-sw" disabled={ocupado} onClick={() => void guardar(() => editarSede(s.id, { activa: !s.activa }))}><span /></button>
          </li>
        ))}
      </ul>
      <label className="d-campo">Nueva sede<input type="text" maxLength={60} placeholder="Ej. Sede Norte" value={nueva} onChange={(e) => setNueva(e.target.value)} /></label>
      <button type="button" className="d-bt p g ancho" disabled={ocupado || !nueva.trim()} onClick={() => void guardar(() => crearSede(nueva.trim()), () => setNueva(''))}>Agregar sede</button>
    </Tarjeta>
  )
}
