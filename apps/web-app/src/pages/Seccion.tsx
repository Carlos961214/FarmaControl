import type { CSSProperties } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { useUsuario } from '../auth/AuthContext'
import * as api from '../api/store'
import { seccionesDe } from '../layout/secciones'
import { leerBorrador } from '../utils/ingresoCaja'
import { Arte, Ficha } from '../components/Arte'
import { Objeto3D } from '../components/Objeto3D'
import { useMovil } from '../utils/useMovil'
import { IcChevronDerecha } from '../components/iconos'

/** Portada de una sección: su ilustración y las opciones que tiene. */
export default function Seccion() {
  const { id } = useParams()
  const usuario = useUsuario()
  const movil = useMovil()
  const db = api.useDb()
  const s = seccionesDe(usuario.rol).find((x) => x.id === id && x.opciones.length > 0)
  if (!s) return <Navigate to="/inicio" replace />

  const porSeparar = db.lotes.filter((l) => (l.estado === 'cuarentena' || l.estado === 'vencido') && l.cantidad > 0).length
  const sinRegistrar = leerBorrador(usuario.id).lineas.length
  const nota: Record<string, string | undefined> = {
    '/entrada?caja=1': sinRegistrar ? `${sinRegistrar} sin registrar` : undefined,
    '/inventario': `${db.productos.length} productos`,
    '/catalogo': `${db.productos.length} productos`,
    '/cuarentena': porSeparar ? `${porSeparar} en cuarentena` : undefined,
    '/stickers': 'Próximamente',
  }

  return (
    <div className="portada" style={{ '--sec': s.color, '--sec-suave': s.suave } as CSSProperties}>
      {/* En el celular el nombre ya está en la barra de arriba */}
      {!movil && (
        <div className="portada-cab">
          <Arte de={s.id} />
          <h1>{s.etiqueta}</h1>
        </div>
      )}
      <nav className="portada-opciones" aria-label={`Opciones de ${s.etiqueta}`}>
        {s.opciones.map((o) => (
          <Link key={o.a} to={o.a} className={nota[o.a] && s.id !== 'recibir' ? 'con-dato' : undefined}>
            {movil ? <Objeto3D de={o.objeto ?? `op-${o.ficha.toLowerCase()}`} /> : <span className="ico"><Ficha de={o.ficha} /></span>}
            <span className="tx">
              <strong>{o.etiqueta}</strong>
              <span>{o.detalle}</span>
              {nota[o.a] && <em>{nota[o.a]}</em>}
            </span>
            <span className="ir"><IcChevronDerecha size={18} /></span>
          </Link>
        ))}
      </nav>
    </div>
  )
}
