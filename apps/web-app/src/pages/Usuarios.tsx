import { useEffect, useState, type ChangeEvent } from 'react'
import { Dialog } from '@mui/material'
import { listarEquipo } from '../api/equipo'
import { Avatar } from '../components/Avatar'
import { BuscarPlegable } from '../components/BuscarPlegable'
import { Carnet, CarnetMini } from '../components/Carnet'
import { EditarUsuario } from '../components/EditarUsuario'
import { useAvisos } from '../components/Avisos'
import { useUsuario } from '../auth/AuthContext'
import * as api from '../api/store'
import { ApiError, type Ficha, type Rol } from '../api/types'
import { Falta } from '../components/ui'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Objeto3D } from '../components/Objeto3D'
import { VISTAS_USUARIOS, type VistaUsuarios } from '../utils/vistasUsuarios'
import { Encabezado, Filtros, Tarjeta } from '../components/diseno'
import { IcAlerta, IcCerrar, IcChevronDerecha, IcLapiz } from '../components/iconos'
import { apilar } from '../components/pila'
import { normalizar } from '../utils/busqueda'
import { fechaHora } from '../utils/formato'
import { useAtras } from '../utils/atras'
import { useMovil } from '../utils/useMovil'

const rolTexto: Record<Rol, string> = { auxiliar: 'Auxiliar', regente: 'Regente', administrador: 'Administrador' }

export default function Usuarios() {
  const yo = useUsuario()
  const db = api.useDb()
  const movil = useMovil()
  // En el celular se entra a cada sección desde tres tarjetas; en el computador son pestañas
  const [params, setParams] = useSearchParams()
  const pedida = VISTAS_USUARIOS.find((v) => v.id === params.get('s'))?.id
  const vista = pedida ?? (movil ? null : 'equipo')
  const setVista = (v: VistaUsuarios) => setParams({ s: v }, { replace: true })
  const [nuevo, setNuevo] = useState({ nombre: '', usuario: '', rol: 'auxiliar' as Rol, passwordTemporal: '' })
  const [error, setError] = useState<string | null>(null)
  const avisar = useAvisos()
  const [cfg, setCfg] = useState(() => ({ ...db.configuracion }))
  const [errorCfg, setErrorCfg] = useState<string | null>(null)
  const cuantos = db.usuarios.length
  const [extras, setExtras] = useState<Record<string, { correo: string; foto: string; ficha: Ficha }>>({})
  const nav = useNavigate()
  const [buscado, setBuscado] = useState('')
  const visibles = db.usuarios.filter((u) => {
    const texto = normalizar(`${u.nombre} ${u.usuario} ${rolTexto[u.rol]} ${extras[u.id]?.correo ?? ''} ${extras[u.id]?.ficha.cedula ?? ''}`)
    return normalizar(buscado).split(/\s+/).every((p) => texto.includes(p))
  })
  const buscador = (
    <>
      <BuscarPlegable valor={buscado} cambiar={setBuscado} texto="Nombre, usuario o rol" resumen={`${db.usuarios.length} ${db.usuarios.length === 1 ? 'persona' : 'personas'}`} />
      {!visibles.length && <p className="d-gris personas-nota" role="status">Nadie coincide con «{buscado.trim()}».</p>}
    </>
  )
  const [abierto, setAbierto] = useState<string | null>(null)
  const grande = db.usuarios.find((u) => u.id === abierto)
  useAtras(!!abierto, () => setAbierto(null))
  const editando = db.usuarios.find((u) => u.id === params.get('u'))
  useEffect(() => {
    listarEquipo()
      .then((l) => setExtras(Object.fromEntries(l.map((u) => [u.id, { correo: u.correo ?? '', foto: u.foto ?? '', ficha: u.ficha ?? {} }]))))
      .catch((e: unknown) => apilar((e as ApiError).message, { tono: 'mal' }))
  }, [cuantos, params])

  const duplicado = db.usuarios.some((u) => u.usuario === nuevo.usuario.trim().toLowerCase())
  const puedeCrear = !!nuevo.nombre && !!nuevo.usuario && !duplicado && nuevo.passwordTemporal.length >= 8
  const faltanUsuario = [!nuevo.nombre.trim() && 'el nombre completo', !nuevo.usuario && 'un usuario', duplicado && 'otro usuario (ese ya existe)', nuevo.passwordTemporal.length < 8 && 'una contraseña de 8 caracteres o más'].filter(Boolean) as string[]

  const crear = async () => {
    if (!puedeCrear) return
    setError(null)
    try {
      await api.crearUsuario(nuevo)
      apilar(`Usuario ${nuevo.usuario} creado. Deberá cambiar la contraseña al ingresar.`)
      setNuevo({ nombre: '', usuario: '', rol: 'auxiliar', passwordTemporal: '' })
      setVista('equipo')
    } catch (e) {
      setError((e as ApiError).message)
    }
  }

  const guardarCfg = async () => {
    setErrorCfg(null)
    try {
      await api.guardarConfiguracion(cfg)
      apilar('Cambios guardados. Las alertas se recalculan con los nuevos valores.')
    } catch (e) {
      setErrorCfg((e as ApiError).message)
    }
  }

  const numero = (k: keyof typeof cfg) => (e: ChangeEvent<HTMLInputElement>) =>
    setCfg((x) => ({ ...x, [k]: Number(e.target.value.replace(/\D/g, '')) }))

  const alternar = (u: (typeof db.usuarios)[number]) => {
    const antes = u.activo
    void api.cambiarActivo(u.id, !antes)
      .then(() => avisar(`${u.nombre} ${antes ? 'desactivado' : 'activado'}.`, { deshacer: () => api.cambiarActivo(u.id, antes) }))
      .catch((e: unknown) => apilar((e as ApiError).message, { tono: 'mal' }))
  }
  // Desde el carnet abierto se reemplaza su entrada del historial, para que «Atrás» vuelva a la lista de una vez
  const editar = (id: string, replace = false) => setParams({ s: 'equipo', u: id }, { replace })
  const cifra = (etiqueta: string, clave: 'diasAvisoVencimiento' | 'diasPlazoSeparacion' | 'diasEscalarAdmin' | 'stockMinimoDefecto', unidad: string) => (
    <label className="d-campo">
      {etiqueta}
      <span className="d-caja"><input inputMode="numeric" value={cfg[clave]} onChange={numero(clave)} aria-label={etiqueta} /><span>{unidad}</span></span>
    </label>
  )
  const vistas = VISTAS_USUARIOS.map((v): [VistaUsuarios, string] => [v.id, v.nombre])

  return (
    <>
      {movil ? <h1 className="t-barra solo-pc">Usuarios y ajustes</h1> : <Encabezado titulo="Usuarios y ajustes" />}
      {!movil && <div className="d-carril"><Filtros etiqueta="Vista" opciones={vistas} valor={vista ?? 'equipo'} elegir={setVista} /></div>}

      {vista === null && (
        <nav className="tareas-hoy" aria-label="Secciones de usuarios y ajustes">
          {VISTAS_USUARIOS.map((v) => (
            <Link key={v.id} to={`/usuarios?s=${v.id}`} className="grupo grupo-cab">
              <Objeto3D de={v.icono} />
              <div><strong>{v.nombre}</strong><span>{v.detalle}</span></div>
              <IcChevronDerecha size={18} />
            </Link>
          ))}
        </nav>
      )}

      {vista === 'equipo' && !editando && !movil && (
        <Tarjeta className="d-860">
          {buscador}
          <ul className="d-equipo">
            {visibles.map((u) => (
              <li key={u.id} style={u.activo ? undefined : { opacity: 0.6 }}>
                <Avatar nombre={u.nombre} foto={extras[u.id]?.foto} />
                <span className="tx">
                  <strong>{u.nombre}{u.id === yo.id && ' (tú)'}</strong>
                  <span>{rolTexto[u.rol]} · {u.usuario}, último ingreso {u.ultimoIngreso ? fechaHora(u.ultimoIngreso) : 'nunca'}{u.debeCambiarPassword && u.activo ? ', contraseña temporal' : ''}</span>
                </span>
                <button type="button" className="lapiz" aria-label={`Editar ${u.nombre}`} onClick={() => editar(u.id)}><IcLapiz /></button>
                <b>{u.activo ? 'Activo' : 'Desactivado'}</b>
                {u.id !== yo.id && u.rol !== 'administrador' && (
                  <button type="button" role="switch" aria-checked={u.activo} aria-label={`Usuario activo: ${u.nombre}`} className="d-sw" onClick={() => alternar(u)}><span /></button>
                )}
              </li>
            ))}
          </ul>
          <p className="d-gris" style={{ margin: 0 }}>Un usuario con movimientos se desactiva, nunca se borra.</p>
        </Tarjeta>
      )}

      {vista === 'equipo' && !editando && movil && (
        <>
          {buscador}
          <ul className="carnets">
            {visibles.map((u) => (
              <li key={u.id}>
                <CarnetMini persona={u} foto={extras[u.id]?.foto ?? ''} soyYo={u.id === yo.id} abrir={() => setAbierto(u.id)} editar={() => editar(u.id)} />
              </li>
            ))}
          </ul>
          <Dialog open={!!grande} onClose={() => setAbierto(null)} aria-label={grande ? `Carnet de ${grande.nombre}` : undefined}
            slotProps={{ paper: { sx: { m: 2, width: 'calc(100% - 32px)', maxWidth: 330, overflow: 'visible', background: 'none', boxShadow: 'none' } } }}>
            {grande && (
              <>
                <Carnet persona={grande} drogueria={db.configuracion.nombreDrogueria} correo={extras[grande.id]?.correo ?? ''} foto={extras[grande.id]?.foto ?? ''} ficha={extras[grande.id]?.ficha ?? {}} soyYo={grande.id === yo.id}
                  editar={() => { setAbierto(null); editar(grande.id, true) }}
                  interruptor={grande.id !== yo.id && grande.rol !== 'administrador' && <button type="button" role="switch" aria-checked={grande.activo} aria-label={`Usuario activo: ${grande.nombre}`} className="d-sw" onClick={() => alternar(grande)}><span /></button>} />
                <button type="button" className="cerrar-carnet" aria-label="Cerrar carnet" onClick={() => setAbierto(null)}><IcCerrar size={20} /></button>
              </>
            )}
          </Dialog>
          <p className="d-gris personas-nota">Un usuario con movimientos se desactiva, nunca se borra.</p>
        </>
      )}

      {vista === 'equipo' && editando && (
        <EditarUsuario key={editando.id} persona={editando} correo={extras[editando.id]?.correo ?? ''} foto={extras[editando.id]?.foto ?? ''} ficha={extras[editando.id]?.ficha ?? {}} soyYo={editando.id === yo.id} cerrar={() => nav(-1)} />
      )}


      {vista === 'crear' && (
        <Tarjeta className="d-640">
          <label className="d-campo">Nombre completo<input type="text" placeholder="Nombre y apellidos" autoComplete="name" value={nuevo.nombre} onChange={(e) => setNuevo({ ...nuevo, nombre: e.target.value })} /></label>
          <label className="d-campo">Usuario<input type="text" autoCapitalize="none" autoCorrect="off" value={nuevo.usuario} onChange={(e) => setNuevo({ ...nuevo, usuario: e.target.value.toLowerCase().replace(/\s/g, '') })} /></label>
          {duplicado && <div role="status" className="msg ba"><IcAlerta size={18} /><span>Ese usuario ya existe.</span></div>}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <strong style={{ fontWeight: 600 }}>Rol</strong>
            <Filtros etiqueta="Rol" opciones={[['auxiliar', 'Auxiliar'], ['regente', 'Regente']]} valor={nuevo.rol} elegir={(rol) => setNuevo({ ...nuevo, rol: rol as Rol })} />
            <span className="d-gris">Hay un solo administrador.</span>
          </div>
          <label className="d-campo">Contraseña temporal<input type="password" placeholder="Mínimo 8 caracteres" autoComplete="new-password" value={nuevo.passwordTemporal} onChange={(e) => setNuevo({ ...nuevo, passwordTemporal: e.target.value })} /></label>
          <span className="d-gris">Se cambia en el primer ingreso.</span>
          {error && <div role="alert" className="msg ba"><IcAlerta size={18} /><span>{error}</span></div>}
          <button type="button" className="d-bt p g ancho" disabled={!puedeCrear} onClick={() => void crear()}>Crear usuario</button>
          <Falta items={faltanUsuario} />
        </Tarjeta>
      )}

      {vista === 'ajustes' && (
        <Tarjeta className="d-640">
          {cifra('Aviso de vencimiento', 'diasAvisoVencimiento', 'días antes')}
          <div className="d-entre">
            <span><strong style={{ display: 'block', fontWeight: 600 }}>Cuarentena</strong><span className="d-gris">Fija por la regla del INVIMA</span></span>
            <strong style={{ fontWeight: 600 }}>30 días antes</strong>
          </div>
          {cifra('Plazo para separar un lote en cuarentena', 'diasPlazoSeparacion', 'días')}
          {cifra('Avisar al administrador si no se ha devuelto y faltan', 'diasEscalarAdmin', 'días')}
          {cifra('Stock mínimo por defecto', 'stockMinimoDefecto', 'cajas')}
          {errorCfg && <div role="alert" className="msg ba"><IcAlerta size={18} /><span>{errorCfg}</span></div>}
          <button type="button" className="d-bt p g ancho" onClick={() => void guardarCfg()}>Guardar cambios</button>
          <p className="d-gris" style={{ margin: 0 }}>Las neveras y áreas se administran en <Link to="/ambiente" className="d-enlace">Temperatura y humedad</Link>.</p>
        </Tarjeta>
      )}
    </>
  )
}
