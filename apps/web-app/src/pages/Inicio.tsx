import { Fragment, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { useUsuario } from '../auth/AuthContext'
import * as api from '../api/store'
import { DiasChip, Vacio } from '../components/ui'
import { Foto } from '../components/Recepcion'
import { Arte } from '../components/Arte'
import { Objeto3D } from '../components/Objeto3D'
import { useMovil } from '../utils/useMovil'
import { seccionesDe } from '../layout/secciones'
import { fecha } from '../utils/formato'
import { useTareas } from '../utils/useTareas'
import { ListaTareas } from '../components/ListaTareas'

export default function Inicio() {
  const usuario = useUsuario()
  const movil = useMovil()
  const db = api.useDb()
  const porVencer = db.lotes.filter((l) => api.conAviso(l) && l.cantidad > 0).sort((a, b) => a.fechaVencimiento.localeCompare(b.fechaVencimiento))
  const tareas = useTareas()

  const hora = new Date().getHours()
  const saludo = hora < 12 ? 'Buenos días' : hora < 19 ? 'Buenas tardes' : 'Buenas noches'
  const aviso = db.configuracion.diasAvisoVencimiento
  const secciones = seccionesDe(usuario.rol)

  return (
    <div className="inicio">
      <h1>{saludo}, {usuario.nombre.split(' ')[0]}</h1>

      <nav className="franjas" aria-label="Secciones">
        {secciones.map((s, i) => (
          <Fragment key={s.id}>
            <Link to={s.a} className={`franja ${s.id}`} style={{ '--sec': s.color } as CSSProperties}>
              {movil ? <Objeto3D de={s.id} /> : <Arte de={s.id} />}
              <strong>{s.etiqueta}</strong>
              <span>{s.detalle}</span>
            </Link>
            {/* En el celular las tareas tienen su propia sección, justo después de la primera */}
            {movil && i === 0 && (
              <Link to="/tareas" className="franja tareas">
                <Objeto3D de="tareas" />
                <strong>Tareas para hoy</strong>
                <span>{tareas.length === 0 ? 'Todo al día' : `${tareas.length} ${tareas.length === 1 ? 'pendiente' : 'pendientes'}`}</span>
              </Link>
            )}
          </Fragment>
        ))}
      </nav>

      {!movil && (
        <div className="inicio-paneles">
          <section className="pn">
            <div className="ph"><h2>Pendiente de hoy</h2></div>
            <ListaTareas tareas={tareas} />
          </section>

          <section className="pn">
            <div className="ph">
              <h2>Próximos a vencer</h2>
              <Link className="b g sm" to="/inventario?filtro=con_aviso">Ver todos</Link>
            </div>
            {porVencer.length === 0 ? <Vacio>Ningún lote vence en {aviso} días o menos.</Vacio> : (
              <ul className="filas">
                {porVencer.slice(0, 5).map((l) => {
                  const p = api.producto(l.productoId)
                  return (
                    <li key={l.id}>
                      <Link to={`/inventario?q=${encodeURIComponent(p.nombreComercial)}`}>
                        <Foto p={p} />
                        <div className="filas-tx">
                          <b>{p.nombreComercial}</b>
                          <small>Lote {l.codigo}, {l.cantidad} cajas · vence {fecha(l.fechaVencimiento)}</small>
                        </div>
                        <DiasChip lote={l} />
                      </Link>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  )
}
