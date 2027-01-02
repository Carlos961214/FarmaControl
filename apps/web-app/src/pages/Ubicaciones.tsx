// Dónde queda cada producto: estantes, puesto de cada uno y búsqueda.
import { useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import * as api from '../api/store'
import type { ApiError, Estante, Producto, Ubicacion } from '../api/types'
import { useUsuario } from '../auth/AuthContext'
import { useAvisos } from '../components/Avisos'
import { Buscar, Encabezado, Miniatura, Tarjeta } from '../components/diseno'
import { IcChevronDerecha, IcChevronIzquierda } from '../components/iconos'

const hasta = (n: number) => Array.from({ length: n }, (_, i) => i + 1)
const cajas = (p: Producto) => { const n = api.disponiblesVenta(p.id); return `${n} ${n === 1 ? 'caja' : 'cajas'}` }

/** El estante dibujado: el nivel 1 es el de abajo y el puesto 1 el de la izquierda. */
function Mueble({ estante, productos, marca, tocar }: {
  estante: Estante
  productos: Producto[]
  marca?: { nivel: number; puesto: number } | null
  tocar?: (nivel: number, puesto: number) => void
}) {
  return (
    <div className="ub-mueble">
      {hasta(estante.niveles).reverse().map((nivel) => (
        <div key={nivel} className="ub-nivel" style={{ gridTemplateColumns: `24px repeat(${estante.puestos}, 1fr)` }}>
          <s aria-hidden="true">{nivel}</s>
          {hasta(estante.puestos).map((puesto) => {
            const hay = productos.filter((p) => p.ubicacion?.estanteId === estante.id && p.ubicacion.nivel === nivel && p.ubicacion.puesto === puesto).length
            const aqui = marca?.nivel === nivel && marca.puesto === puesto
            return (
              <button
                key={puesto}
                type="button"
                className={aqui ? 'aqui' : hay ? 'lleno' : ''}
                aria-pressed={aqui}
                aria-label={`Nivel ${nivel}, puesto ${puesto}${hay ? `, ${hay} ${hay === 1 ? 'producto' : 'productos'}` : ''}`}
                disabled={!tocar}
                onClick={() => tocar?.(nivel, puesto)}
              >
                {aqui ? 'Aquí' : puesto}
                {hay > 0 && !aqui && <small>{hay}</small>}
              </button>
            )
          })}
        </div>
      ))}
    </div>
  )
}

function Fila({ p, abrir }: { p: Producto; abrir: () => void }) {
  return (
    <li>
      <button type="button" onClick={abrir}>
        <Miniatura producto={p} size={48} />
        <span><strong>{p.nombreComercial}</strong><small>{api.textoUbicacion(p) || 'Sin ubicación'}</small></span>
        <IcChevronDerecha size={18} />
      </button>
    </li>
  )
}

function Contador({ nombre, valor, cambiar }: { nombre: string; valor: number; cambiar: (n: number) => void }) {
  return (
    <div className="ub-paso">
      <span>{nombre}</span>
      <button type="button" aria-label={`Menos ${nombre.toLowerCase()}`} disabled={valor <= 1} onClick={() => cambiar(valor - 1)}>−</button>
      <b aria-live="polite">{valor}</b>
      <button type="button" aria-label={`Más ${nombre.toLowerCase()}`} disabled={valor >= 8} onClick={() => cambiar(valor + 1)}>+</button>
    </div>
  )
}

/** Un producto: dónde está, o tocar el puesto donde queda. */
function DelProducto({ p, estantes, productos, guardar, guardando, crear }: {
  p: Producto
  estantes: Estante[]
  productos: Producto[]
  guardar: (u: Ubicacion | null) => Promise<boolean>
  guardando: boolean
  crear: () => void
}) {
  const guardada = estantes.some((e) => e.id === p.ubicacion?.estanteId) ? p.ubicacion! : null
  const [editando, setEditando] = useState(!guardada)
  const [elegida, setElegida] = useState<Ubicacion | null>(guardada)
  const ver = editando ? elegida : guardada
  const estante = estantes.find((e) => e.id === (editando ? elegida?.estanteId : guardada?.estanteId)) ?? estantes[0]

  return (
    <>
      <div className="ub-prod">
        <Miniatura producto={p} size={56} />
        <span><strong>{p.nombreComercial}</strong><small>{cajas(p)}</small></span>
      </div>
      {!estante ? (
        <Tarjeta>
          <p>Primero crea un estante.</p>
          <button type="button" className="d-bt p ancho" onClick={crear}>Crear un estante</button>
        </Tarjeta>
      ) : (
        <>
          {!editando && <div className="ub-donde"><small>Búscalo en</small><b>{estante.nombre}<br />Nivel {guardada!.nivel} · Puesto {guardada!.puesto}</b></div>}
          {editando && (
            <>
              <div className="ub-tabs" role="tablist">
                {estantes.map((e) => <button key={e.id} type="button" role="tab" aria-selected={e.id === estante.id} className={e.id === estante.id ? 'on' : ''} onClick={() => setElegida({ estanteId: e.id, nivel: 0, puesto: 0 })}>{e.nombre}</button>)}
              </div>
              <h2 className="ub-tit">Toca el puesto donde queda</h2>
            </>
          )}
          <Mueble
            estante={estante}
            productos={productos}
            marca={ver?.estanteId === estante.id ? ver : null}
            tocar={editando ? (nivel, puesto) => setElegida({ estanteId: estante.id, nivel, puesto }) : undefined}
          />
          {editando ? (
            <>
              <button type="button" className="d-bt p ancho" disabled={guardando || !elegida?.nivel} onClick={() => void guardar(elegida).then((ok) => ok && setEditando(false))}>
                {elegida?.nivel ? `Guardar: nivel ${elegida.nivel}, puesto ${elegida.puesto}` : 'Elige un puesto'}
              </button>
              {guardada && <button type="button" className="d-enlace" disabled={guardando} onClick={() => void guardar(null).then((ok) => { if (ok) setElegida(null) })}>Quitar la ubicación</button>}
            </>
          ) : (
            <button type="button" className="d-bt ancho" onClick={() => { setElegida(guardada); setEditando(true) }}>Cambiar ubicación</button>
          )}
        </>
      )}
    </>
  )
}

export default function Ubicaciones() {
  const db = api.useDb()
  const usuario = useUsuario()
  const avisar = useAvisos()
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useState('')
  const [nombre, setNombre] = useState('')
  const [niveles, setNiveles] = useState(4)
  const [puestos, setPuestos] = useState(4)
  const [guardando, setGuardando] = useState(false)
  const [puesto, setPuesto] = useState<{ nivel: number; puesto: number } | null>(null)
  const [borrar, setBorrar] = useState(false)

  const estantes = db.estantes ?? []
  const productos = db.productos.filter((p) => p.activo)
  const producto = productos.find((p) => p.id === params.get('p'))
  const estante = estantes.find((e) => e.id === params.get('e'))

  const ir = (a: Record<string, string>) => { setPuesto(null); setBorrar(false); setParams(a) }

  async function hacer(accion: () => Promise<void>, listo: string): Promise<boolean> {
    setGuardando(true)
    try {
      await accion()
      avisar(listo)
      return true
    } catch (e) {
      avisar((e as ApiError).message || 'No se pudo guardar. Revisa la conexión.', { tono: 'mal' })
      return false
    } finally {
      setGuardando(false)
    }
  }

  const volver = (producto || estante) && (
    <button type="button" className="d-enlace ub-volver" onClick={() => ir({})}><IcChevronIzquierda size={18} />Estantes</button>
  )

  if (producto) {
    return (
      <div className="ub">
        <Encabezado titulo="Ubicaciones" />
        {volver}
        <DelProducto
          key={producto.id}
          p={producto}
          estantes={estantes}
          productos={productos}
          guardando={guardando}
          crear={() => ir({})}
          guardar={(u) => hacer(() => api.ubicarProducto(producto.id, u), u ? 'Ubicación guardada.' : 'Ubicación quitada.')}
        />
      </div>
    )
  }

  if (estante) {
    const del = productos
      .filter((p) => p.ubicacion?.estanteId === estante.id && (!puesto || (p.ubicacion.nivel === puesto.nivel && p.ubicacion.puesto === puesto.puesto)))
      .sort((a, b) => a.ubicacion!.nivel - b.ubicacion!.nivel || a.ubicacion!.puesto - b.ubicacion!.puesto)
    return (
      <div className="ub">
        <Encabezado titulo="Ubicaciones" />
        {volver}
        <h2 className="ub-tit">{estante.nombre}</h2>
        <Mueble estante={estante} productos={productos} marca={puesto} tocar={(nivel, n) => setPuesto(puesto?.nivel === nivel && puesto.puesto === n ? null : { nivel, puesto: n })} />
        <h2 className="ub-tit">{puesto ? `Nivel ${puesto.nivel} · Puesto ${puesto.puesto}` : 'Productos en este estante'}</h2>
        {del.length ? <ul className="ub-lista">{del.map((p) => <Fila key={p.id} p={p} abrir={() => ir({ p: p.id })} />)}</ul> : <p className="ub-vacio">Todavía no hay productos aquí. Búscalo en «Estantes» y elige su puesto.</p>}
        {usuario.rol !== 'auxiliar' && (borrar ? (
          <div className="ub-borrar">
            <p>Sus productos quedarán sin ubicación.</p>
            <button type="button" className="d-bt" onClick={() => setBorrar(false)}>Cancelar</button>
            <button type="button" className="d-bt p" disabled={guardando} onClick={() => void hacer(() => api.eliminarEstante(estante.id), 'Estante eliminado.').then((ok) => ok && ir({}))}>Eliminar</button>
          </div>
        ) : <button type="button" className="d-enlace" onClick={() => setBorrar(true)}>Eliminar estante</button>)}
      </div>
    )
  }

  const encontrados = q.trim() ? api.buscarProductos(q.trim()).filter((p) => p.activo).slice(0, 12) : []

  function crear(e: FormEvent) {
    e.preventDefault()
    void hacer(() => api.crearEstante({ nombre: nombre.trim(), niveles, puestos }), 'Estante creado.').then((ok) => ok && setNombre(''))
  }

  return (
    <div className="ub">
      <Encabezado titulo="Ubicaciones" />
      <Buscar valor={q} cambiar={setQ} texto="¿Qué producto buscas?" />
      {q.trim() ? (
        encontrados.length ? <ul className="ub-lista">{encontrados.map((p) => <Fila key={p.id} p={p} abrir={() => ir({ p: p.id })} />)}</ul> : <p className="ub-vacio">No encontramos ese producto.</p>
      ) : (
        <>
          {estantes.length > 0 && (
            <ul className="ub-lista">
              {estantes.map((e) => {
                const n = productos.filter((p) => p.ubicacion?.estanteId === e.id).length
                return (
                  <li key={e.id}>
                    <button type="button" onClick={() => ir({ e: e.id })}>
                      <span><strong>{e.nombre}</strong><small>{e.niveles} {e.niveles === 1 ? 'nivel' : 'niveles'} · {n} {n === 1 ? 'producto' : 'productos'}</small></span>
                      <IcChevronDerecha size={18} />
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
          <Tarjeta titulo="Nuevo estante">
            <form className="d-pila" onSubmit={crear}>
              <label className="d-campo">Nombre o número<input type="text" maxLength={40} value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Estante 1" /></label>
              <div className="ub-pasos">
                <Contador nombre="Niveles" valor={niveles} cambiar={setNiveles} />
                <Contador nombre="Puestos" valor={puestos} cambiar={setPuestos} />
              </div>
              <button type="submit" className="d-bt p ancho" disabled={guardando || !nombre.trim()}>Crear estante</button>
            </form>
          </Tarjeta>
        </>
      )}
    </div>
  )
}
