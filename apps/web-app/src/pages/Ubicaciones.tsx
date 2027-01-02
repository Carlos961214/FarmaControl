// Dónde queda cada producto. Cuatro secciones: crear estantes, asignar escaneando, consultar y pendientes.
import { lazy, Suspense, useEffect, useRef, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import * as api from '../api/store'
import { codigosDe, tieneEan } from '../api/store'
import type { ApiError, Estante, Producto, Ubicacion } from '../api/types'
import { useUsuario } from '../auth/AuthContext'
import { useAvisos } from '../components/Avisos'
import { Buscar, Encabezado, Miniatura, Tarjeta } from '../components/diseno'
import { IcChevronDerecha, IcChevronIzquierda, IcEscanear } from '../components/iconos'
import { Objeto3D } from '../components/Objeto3D'
import { useAtras } from '../utils/atras'
import { precalentarLector } from '../utils/lectorRapido'

const EscanerCamara = lazy(() => import('../components/EscanerCamara'))

type Vista = 'crear' | 'asignar' | 'consultar' | 'sin'
const VISTAS: { v: Vista; titulo: string; detalle: string; objeto: string }[] = [
  { v: 'crear', titulo: 'Crear ubicación', detalle: 'Los estantes que tienes disponibles', objeto: 'op-existencias' },
  { v: 'asignar', titulo: 'Asignar ubicación', detalle: 'Escanea el producto y elige dónde queda', objeto: 'op-conteos' },
  { v: 'consultar', titulo: 'Consultar ubicación', detalle: 'Por nombre o código de barras', objeto: 'op-catalogo' },
  { v: 'sin', titulo: 'Productos sin ubicación', detalle: 'Los que falta por ubicar', objeto: 'tarea-agotado' },
]

const hasta = (n: number) => Array.from({ length: n }, (_, i) => i + 1)
const cuantos = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

/** Por nombre o principio; si son solo números, por código de barras (completo o una parte). */
function buscar(q: string, productos: Producto[]) {
  const t = q.trim()
  if (/^\d{4,}$/.test(t)) return productos.filter((p) => tieneEan(p, t) || codigosDe(p).some((e) => e.includes(t)))
  return api.buscarProductos(t).filter((p) => p.activo)
}

/** El estante dibujado: el nivel 1 es el de abajo y el puesto 1 el de la izquierda. */
function Mueble({ estante, productos = [], marca, tocar }: {
  estante: Pick<Estante, 'id' | 'niveles' | 'puestos'>
  productos?: Producto[]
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
                aria-label={`Nivel ${nivel}, puesto ${puesto}${hay ? `, ${cuantos(hay, 'producto', 'productos')}` : ''}`}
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

function Lista({ productos, abrir }: { productos: Producto[]; abrir: (p: Producto) => void }) {
  return (
    <ul className="ub-lista">
      {productos.map((p) => (
        <li key={p.id}>
          <button type="button" onClick={() => abrir(p)}>
            <Miniatura producto={p} size={48} />
            <span><strong>{p.nombreComercial}</strong><small>{api.textoUbicacion(p) || 'Sin ubicación'}</small></span>
            <IcChevronDerecha size={18} />
          </button>
        </li>
      ))}
    </ul>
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

/** Un producto a pantalla completa: dónde está, o escoger estante y puesto. */
function DelProducto({ p, estantes, productos, editarYa, guardando, cerrar, guardar, crear }: {
  p: Producto
  estantes: Estante[]
  productos: Producto[]
  /** En «Asignar» se entra escogiendo; en «Consultar», mirando. */
  editarYa: boolean
  guardando: boolean
  cerrar: () => void
  guardar: (u: Ubicacion | null) => void
  crear: () => void
}) {
  const guardada = estantes.some((e) => e.id === p.ubicacion?.estanteId) ? p.ubicacion! : null
  const [editando, setEditando] = useState(editarYa || !guardada)
  const [elegida, setElegida] = useState<Ubicacion | null>(guardada)
  const ver = editando ? elegida : guardada
  const estante = estantes.find((e) => e.id === ver?.estanteId) ?? estantes[0]
  const n = api.disponiblesVenta(p.id)

  return createPortal(
    <div className="ct ub-ct" aria-label={p.nombreComercial}>
      <div className="ct-cima">
        <header>
          <button type="button" className="ct-atras" aria-label="Volver" onClick={cerrar}><IcChevronDerecha size={22} /></button>
          <span>{editando ? 'Asignar ubicación' : 'Consultar ubicación'}</span>
        </header>
        <div className="ct-ficha">
          {p.imagenUrl ? <Miniatura producto={p} size={88} /> : <Objeto3D de="op-caja" />}
          <h1>{p.nombreComercial}</h1>
          <p>{cuantos(n, 'caja', 'cajas')} · EAN …{codigosDe(p).map((e) => e.slice(-6)).join(' · …')}</p>
        </div>
        {!editando && (
          <div className="ub-donde">
            <small>Búscalo en</small>
            <b>{estante.nombre}</b>
            <span>Nivel {guardada!.nivel} · Puesto {guardada!.puesto}</span>
          </div>
        )}
        {editando && guardada && <p className="ub-antes">Ahora está en {api.textoUbicacion(p)}</p>}
      </div>
      <div className="ct-hoja">
        {!estante ? (
          <>
            <p className="ct-vacio">Todavía no tienes estantes. Crea el primero.</p>
            <button type="button" className="ct-pri" onClick={crear}>Crear ubicación</button>
          </>
        ) : (
          <>
            {editando && (
              <>
                <h2 className="ct-tit">1. ¿En qué estante?</h2>
                <div className="ub-tabs" role="radiogroup" aria-label="Estante">
                  {estantes.map((e) => <button key={e.id} type="button" role="radio" aria-checked={e.id === estante.id} className={e.id === estante.id ? 'on' : ''} onClick={() => setElegida({ estanteId: e.id, nivel: 0, puesto: 0 })}>{e.nombre}</button>)}
                </div>
                <h2 className="ct-tit">2. Toca el puesto<span>Nivel 1 es el de abajo</span></h2>
              </>
            )}
            <Mueble
              estante={estante}
              productos={productos}
              marca={ver?.estanteId === estante.id ? ver : null}
              tocar={editando ? (nivel, puesto) => setElegida({ estanteId: estante.id, nivel, puesto }) : undefined}
            />
            {editando && guardada && <button type="button" className="d-enlace" disabled={guardando} onClick={() => guardar(null)}>Quitar la ubicación</button>}
            <div className="ct-pie">
              {editando ? (
                <button type="button" className="ct-pri" disabled={guardando || !elegida?.nivel} onClick={() => guardar(elegida)}>
                  {guardando ? 'Guardando…' : elegida?.nivel ? `Guardar en ${estante.nombre} · ${elegida.nivel}-${elegida.puesto}` : 'Toca un puesto'}
                </button>
              ) : (
                <button type="button" className="ct-pri" onClick={() => setEditando(true)}>Cambiar ubicación</button>
              )}
            </div>
          </>
        )}
      </div>
    </div>,
    document.body,
  )
}

export default function Ubicaciones() {
  const db = api.useDb()
  const usuario = useUsuario()
  const avisar = useAvisos()
  const navigate = useNavigate()
  const { state } = useLocation()
  const [params, setParams] = useSearchParams()
  const vista = VISTAS.find((x) => x.v === params.get('v'))
  const v = vista?.v

  const [q, setQ] = useState('')
  const [pid, setPid] = useState<string | null>(null)
  const [eid, setEid] = useState<string | null>(null)
  const [camara, setCamara] = useState(false)
  const [nombre, setNombre] = useState('')
  const [niveles, setNiveles] = useState(4)
  const [puestos, setPuestos] = useState(4)
  const [guardando, setGuardando] = useState(false)
  const [borrar, setBorrar] = useState(false)
  /** La caja que se acaba de guardar o dejar: la cámara suele volver a verla. */
  const ultimo = useRef({ id: '', hora: 0 })

  const estantes = db.estantes ?? []
  const productos = db.productos.filter((p) => p.activo)
  const sin = productos.filter((p) => !estantes.some((e) => e.id === p.ubicacion?.estanteId))
  const producto = productos.find((p) => p.id === pid)
  const estante = estantes.find((e) => e.id === eid)

  /** Deja el producto sin guardar; en «Asignar» se vuelve a la cámara. */
  const soltar = () => { if (pid) ultimo.current = { id: pid, hora: Date.now() }; setPid(null); if (v === 'asignar') setCamara(true) }

  useAtras(!!producto, soltar)
  useAtras(!!estante, () => { setEid(null); setBorrar(false) })
  useAtras(camara && v === 'consultar', () => setCamara(false))

  // «Asignar» abre de una vez el escáner
  useEffect(() => {
    setQ(''); setPid(null); setEid(null); setCamara(v === 'asignar')
    if (v === 'asignar' || v === 'consultar') precalentarLector()
  }, [v])

  const ir = (a: Vista) => setParams({ v: a }, { state: { dentro: true } })
  const menu = () => ((state as { dentro?: boolean } | null)?.dentro ? navigate(-1) : setParams({}, { replace: true }))

  async function hacer(accion: () => Promise<void>, listo: string): Promise<boolean> {
    setGuardando(true)
    try {
      await accion()
      avisar(listo, { duracion: 1800 })
      return true
    } catch (e) {
      avisar((e as ApiError).message || 'No se pudo guardar. Revisa la conexión.', { tono: 'mal' })
      return false
    } finally {
      setGuardando(false)
    }
  }

  const ficha = producto && (
    <DelProducto
      key={producto.id}
      p={producto}
      estantes={estantes}
      productos={productos}
      editarYa={v !== 'consultar'}
      guardando={guardando}
      cerrar={soltar}
      crear={() => { setPid(null); ir('crear') }}
      guardar={(u) => void hacer(() => api.ubicarProducto(producto.id, u), u ? `${producto.nombreComercial}: ubicación guardada.` : 'Ubicación quitada.').then((ok) => {
        if (!ok) return
        ultimo.current = { id: producto.id, hora: Date.now() }
        setPid(null)
        // En «Asignar» se sigue con la siguiente caja
        if (v === 'asignar') { setQ(''); setCamara(true) }
      })}
    />
  )

  const escaner = camara && !producto && (
    <Suspense fallback={null}>
      <EscanerCamara
        cerrar={() => (v === 'asignar' ? menu() : setCamara(false))}
        resumen="Cerrar"
        textoManual="Buscar por nombre"
        ingresarCodigo={() => setCamara(false)}
        sinEscanear={() => setCamara(false)}
        alLeer={(codigo) => {
          const p = productos.find((x) => tieneEan(x, codigo))
          if (!p) return { ok: false, titulo: 'Código no encontrado', detalle: codigo }
          if (p.id === ultimo.current.id && Date.now() - ultimo.current.hora < 5000) return { ok: true, titulo: p.nombreComercial, detalle: 'Acabas de verlo. Pasa a la siguiente caja.' }
          setCamara(false)
          setPid(p.id)
          return { ok: true, titulo: p.nombreComercial }
        }}
      />
    </Suspense>
  )

  if (!vista) {
    const nota: Record<Vista, string> = {
      crear: estantes.length ? cuantos(estantes.length, 'estante', 'estantes') : 'Empieza aquí',
      asignar: '',
      consultar: '',
      sin: sin.length ? cuantos(sin.length, 'pendiente', 'pendientes') : 'Todos ubicados',
    }
    return (
      <div className="ub">
        <Encabezado titulo="Ubicaciones" />
        <nav className="ub-menu" aria-label="Secciones de ubicaciones">
          {VISTAS.map((o) => (
            <button key={o.v} type="button" onClick={() => ir(o.v)}>
              <Objeto3D de={o.objeto} />
              <span><strong>{o.titulo}</strong><small>{o.detalle}</small>{nota[o.v] && <em className={o.v === 'sin' && sin.length ? 'falta' : ''}>{nota[o.v]}</em>}</span>
              <IcChevronDerecha size={18} />
            </button>
          ))}
        </nav>
      </div>
    )
  }

  function crear(e: FormEvent) {
    e.preventDefault()
    void hacer(() => api.crearEstante({ nombre: nombre.trim(), niveles, puestos }), 'Estante creado.').then((ok) => ok && setNombre(''))
  }

  const encontrados = q.trim() ? buscar(q, productos).slice(0, 15) : []
  const resultados = encontrados.length ? <Lista productos={encontrados} abrir={(p) => setPid(p.id)} /> : <p className="ub-vacio">No encontramos ese producto.</p>

  return (
    <div className="ub">
      <Encabezado titulo={vista.titulo} />
      <button type="button" className="d-enlace ub-volver" onClick={menu}><IcChevronIzquierda size={18} />Ubicaciones</button>

      {v === 'crear' && (estante ? (
        <>
          <h2 className="ub-tit">{estante.nombre}</h2>
          <Mueble estante={estante} productos={productos} />
          <Lista productos={productos.filter((p) => p.ubicacion?.estanteId === estante.id)} abrir={(p) => setPid(p.id)} />
          {usuario.rol !== 'auxiliar' && (borrar ? (
            <div className="ub-borrar">
              <p>Sus productos quedarán sin ubicación.</p>
              <button type="button" className="d-bt" onClick={() => setBorrar(false)}>Cancelar</button>
              <button type="button" className="d-bt p" disabled={guardando} onClick={() => void hacer(() => api.eliminarEstante(estante.id), 'Estante eliminado.').then((ok) => { if (ok) { setEid(null); setBorrar(false) } })}>Eliminar</button>
            </div>
          ) : <button type="button" className="d-enlace" onClick={() => setBorrar(true)}>Eliminar estante</button>)}
        </>
      ) : (
        <>
          <Tarjeta titulo="Nuevo estante">
            <form className="d-pila" onSubmit={crear}>
              <label className="d-campo">Nombre o número<input type="text" maxLength={40} value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Estante 1" /></label>
              <div className="ub-pasos">
                <Contador nombre="Niveles" valor={niveles} cambiar={setNiveles} />
                <Contador nombre="Puestos" valor={puestos} cambiar={setPuestos} />
              </div>
              <Mueble estante={{ id: '', niveles, puestos }} />
              <button type="submit" className="d-bt p ancho" disabled={guardando || !nombre.trim()}>Crear estante</button>
            </form>
          </Tarjeta>
          {estantes.length > 0 && <h2 className="ub-tit">Tus estantes</h2>}
          <ul className="ub-lista">
            {estantes.map((e) => (
              <li key={e.id}>
                <button type="button" onClick={() => setEid(e.id)}>
                  <Objeto3D de="op-existencias" />
                  <span><strong>{e.nombre}</strong><small>{cuantos(e.niveles, 'nivel', 'niveles')} · {cuantos(productos.filter((p) => p.ubicacion?.estanteId === e.id).length, 'producto', 'productos')}</small></span>
                  <IcChevronDerecha size={18} />
                </button>
              </li>
            ))}
          </ul>
        </>
      ))}

      {v === 'asignar' && (
        <>
          <button type="button" className="d-bt p ancho" onClick={() => setCamara(true)}><IcEscanear size={20} />Escanear producto</button>
          <Buscar valor={q} cambiar={setQ} texto="O búscalo por nombre o código" />
          {q.trim() !== '' && resultados}
        </>
      )}

      {v === 'consultar' && (
        <>
          <Buscar valor={q} cambiar={setQ} texto="Nombre o código de barras (EAN)" />
          <button type="button" className="d-bt ancho" onClick={() => setCamara(true)}><IcEscanear size={20} />Escanear</button>
          {q.trim() !== '' && resultados}
        </>
      )}

      {v === 'sin' && (sin.length ? (
        <>
          <p className="ub-vacio">{cuantos(sin.length, 'producto todavía no tiene', 'productos todavía no tienen')} ubicación. Toca uno para asignarla.</p>
          <Lista productos={sin} abrir={(p) => setPid(p.id)} />
        </>
      ) : <p className="ub-vacio">Todos tus productos tienen ubicación.</p>)}

      {escaner}
      {ficha}
    </div>
  )
}
