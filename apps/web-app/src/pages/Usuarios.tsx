import { useEffect, useState, type ChangeEvent } from 'react'
import { asignarSedes, listarSedes, type Sede } from '../api/sedes'
import { Hoja } from '../components/Hoja'
import { SedesAdmin } from '../components/SedesAdmin'
import { useAvisos } from '../components/Avisos'
import { useUsuario } from '../auth/AuthContext'
import * as api from '../api/store'
import { ApiError, type Rol } from '../api/types'
import { Falta } from '../components/ui'
import { Link, useSearchParams } from 'react-router-dom'
import { Objeto3D } from '../components/Objeto3D'
import { VISTAS_USUARIOS, type VistaUsuarios } from '../utils/vistasUsuarios'
import { Encabezado, Filtros, Tarjeta } from '../components/diseno'
import { IcAlerta, IcChevronDerecha } from '../components/iconos'
import { apilar } from '../components/pila'
import { fechaHora } from '../utils/formato'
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
  const [sedes, setSedes] = useState<Sede[]>([])
  /** id de la persona cuyas sedes se están eligiendo */
  const [eligiendo, setEligiendo] = useState<string | null>(null)
  const cuantos = db.usuarios.length
  useEffect(() => {
    listarSedes().then(setSedes).catch((e: unknown) => apilar((e as ApiError).message, { tono: 'mal' }))
  }, [cuantos])
  const activas = sedes.filter((s) => s.activa)
  const persona = db.usuarios.find((u) => u.id === eligiendo)
  const sedesDe = (uid: string) => activas.filter((s) => s.usuarios.includes(uid))
  const alternarSede = (uid: string, sede: string) => {
    const antes = sedesDe(uid).map((s) => s.id)
    const nuevas = antes.includes(sede) ? antes.filter((x) => x !== sede) : [...antes, sede]
    if (!nuevas.length) return apilar('Debe quedar al menos una sede.', { tono: 'mal' })
    void asignarSedes(uid, nuevas).then(setSedes).catch((e: unknown) => apilar((e as ApiError).message, { tono: 'mal' }))
  }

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
  const iniciales2 = (n: string) => n.split(/\s+/).map((x) => x[0]).join('').slice(0, 2).toUpperCase()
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

      {vista === 'equipo' && (
        <Tarjeta className="d-860">
          <ul className="d-equipo">
            {db.usuarios.map((u) => (
              <li key={u.id} style={u.activo ? undefined : { opacity: 0.6 }}>
                <span className="av" aria-hidden="true">{iniciales2(u.nombre)}</span>
                <span className="tx">
                  <strong>{u.nombre}{u.id === yo.id && ' (tú)'}</strong>
                  <span>{rolTexto[u.rol]} · {u.usuario}, último ingreso {u.ultimoIngreso ? fechaHora(u.ultimoIngreso) : 'nunca'}{u.debeCambiarPassword && u.activo ? ', contraseña temporal' : ''}</span>
                  {activas.length > 1 && u.rol !== 'administrador' && (
                    <button type="button" className="d-enlace sedes-de" onClick={() => setEligiendo(u.id)}>Sedes: {sedesDe(u.id).map((s) => s.nombre).join(', ') || 'ninguna'}</button>
                  )}
                </span>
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

      <Hoja abierta={!!persona} onCerrar={() => setEligiendo(null)} titulo={persona?.nombre ?? ''} subtitulo="Sedes en las que puede trabajar">
        <div className="ajustes-cel">
          {activas.map((s) => (
            <label key={s.id}>
              {s.nombre}
              <button type="button" role="switch" aria-checked={!!persona && s.usuarios.includes(persona.id)} className="d-sw" onClick={() => persona && alternarSede(persona.id, s.id)}><span /></button>
            </label>
          ))}
        </div>
      </Hoja>

      {vista === 'sedes' && <SedesAdmin sedes={sedes} alCambiar={setSedes} />}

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
