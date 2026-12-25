import { useState, type ChangeEvent } from 'react'
import { Snackbar } from '@mui/material'
import { useAvisos } from '../components/Avisos'
import { useUsuario } from '../auth/AuthContext'
import * as api from '../api/store'
import { ApiError, type Rol } from '../api/types'
import { Avatar, Falta, Panel, Reglas, Tag } from '../components/ui'
import { IcAlerta, IcAjustes, IcCampana, IcChevronDerecha, IcUsuarios } from '../components/iconos'
import { CabeceraSeccion, MenuSecciones, useSeccion } from '../components/Secciones'
import { fechaHora } from '../utils/formato'
import { useMovil } from '../utils/useMovil'

const rolTexto: Record<Rol, string> = { auxiliar: 'Auxiliar', regente: 'Regente', administrador: 'Administrador' }

export default function Usuarios() {
  const yo = useUsuario()
  const db = api.useDb()
  const movil = useMovil()
  const sec = useSeccion()
  const [nuevo, setNuevo] = useState({ nombre: '', usuario: '', rol: 'auxiliar' as Rol, passwordTemporal: '' })
  const [error, setError] = useState<string | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const avisar = useAvisos()
  const [cfg, setCfg] = useState(() => ({ ...db.configuracion }))
  const [errorCfg, setErrorCfg] = useState<string | null>(null)

  const activos = db.usuarios.filter((u) => u.activo).length
  const desactivados = db.usuarios.length - activos
  const duplicado = db.usuarios.some((u) => u.usuario === nuevo.usuario.trim().toLowerCase())
  const puedeCrear = !!nuevo.nombre && !!nuevo.usuario && !duplicado && nuevo.passwordTemporal.length >= 8
  const faltanUsuario = [!nuevo.nombre.trim() && 'el nombre completo', !nuevo.usuario && 'un usuario', duplicado && 'otro usuario (ese ya existe)', nuevo.passwordTemporal.length < 8 && 'una contraseña de 8 caracteres o más'].filter(Boolean) as string[]

  const crear = async () => {
    if (!puedeCrear) return
    setError(null)
    try {
      await api.crearUsuario(nuevo)
      setMsg(`Usuario ${nuevo.usuario} creado. Deberá cambiar la contraseña al ingresar.`)
      setNuevo({ nombre: '', usuario: '', rol: 'auxiliar', passwordTemporal: '' })
      if (movil) sec.abrir('equipo', { reemplazar: true })
    } catch (e) {
      setError((e as ApiError).message)
    }
  }

  const guardarCfg = async () => {
    setErrorCfg(null)
    try {
      await api.guardarConfiguracion(cfg)
      setMsg('Cambios guardados. Las alertas se recalculan con los nuevos valores.')
    } catch (e) {
      setErrorCfg((e as ApiError).message)
    }
  }

  const numero = (k: keyof typeof cfg) => (e: ChangeEvent<HTMLInputElement>) =>
    setCfg((x) => ({ ...x, [k]: Number(e.target.value.replace(/\D/g, '')) }))

  const ajustes: [string, React.ReactNode, keyof typeof cfg | null, string][] = [
    ['Aviso de vencimiento', null, 'diasAvisoVencimiento', 'días'],
    ['Cuarentena', <span className="mu" style={{ fontSize: 12.5 }}>· fija por la regla del INVIMA</span>, null, 'días'],
    ['Plazo para separar un lote en cuarentena', null, 'diasPlazoSeparacion', 'día'],
    ['Avisar al administrador si no se ha devuelto y faltan', null, 'diasEscalarAdmin', 'días'],
    ['Stock mínimo por defecto', null, 'stockMinimoDefecto', 'cajas'],
  ]

  const nevera = (
    <p className="mu" style={{ fontSize: 13, margin: '0 0 12px' }}>
      Las neveras, las áreas y sus rangos de temperatura y humedad se administran en <strong>Temperatura y humedad</strong>.
    </p>
  )

  const alternar = (u: (typeof db.usuarios)[number]) => {
    const antes = u.activo
    void api.cambiarActivo(u.id, !antes)
      .then(() => avisar(`${u.nombre} ${antes ? 'desactivado' : 'activado'}.`, { deshacer: () => api.cambiarActivo(u.id, antes) }))
      .catch((e: unknown) => setMsg((e as ApiError).message))
  }

  const formulario = (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <label className="fl">
        Nombre completo
        <input type="text" placeholder="Nombre y apellidos" autoComplete="name" value={nuevo.nombre} onChange={(e) => setNuevo({ ...nuevo, nombre: e.target.value })} />
      </label>
      <div className="g2 m-g2" style={{ gridTemplateColumns: '1fr 1fr' }}>
        <label className={duplicado ? 'fl err' : 'fl'}>
          Usuario
          <input className="mono" type="text" autoCapitalize="none" autoCorrect="off" value={nuevo.usuario} onChange={(e) => setNuevo({ ...nuevo, usuario: e.target.value.toLowerCase().replace(/\s/g, '') })} />
          <span className="h">{duplicado ? 'Ese usuario ya existe' : 'No se puede repetir'}</span>
        </label>
        <label className="fl">
          Rol
          <select value={nuevo.rol} onChange={(e) => setNuevo({ ...nuevo, rol: e.target.value as Rol })}>
            <option value="auxiliar">Auxiliar</option>
            <option value="regente">Regente</option>
          </select>
          <span className="h">Hay un solo administrador</span>
        </label>
      </div>
      <label className="fl">
        Contraseña temporal
        <input type="password" autoComplete="new-password" value={nuevo.passwordTemporal} onChange={(e) => setNuevo({ ...nuevo, passwordTemporal: e.target.value })} />
        <span className="h">Se cambia en el primer ingreso.</span>
        <Reglas items={[{ ok: nuevo.passwordTemporal.length >= 8, texto: 'Mínimo 8 caracteres' }]} />
      </label>
      {error && <div role="alert" className="msg ba"><IcAlerta size={18} /><span>{error}</span></div>}
      <button type="button" className={`b ${puedeCrear ? 'p' : 'off'}${movil ? ' m-full' : ''}`} style={movil ? undefined : { alignSelf: 'flex-start' }} onClick={() => void crear()}>Crear usuario</button>
      <Falta items={faltanUsuario} />
    </div>
  )

  if (movil) {
    const equipo = (
      <div className="m-card m-list">
        {db.usuarios.map((u) => (
          <button key={u.id} type="button" className={`usr-fila${u.activo ? '' : ' off'}`} onClick={() => sec.abrir(`u:${u.id}`)}>
            <Avatar nombre={u.nombre} size={44} />
            <span className="usr-tx">
              <b>{u.nombre}</b>
              <small><span className="mono">{u.usuario}</span> · {rolTexto[u.rol]}{u.id === yo.id && ' · Tú'}</small>
            </span>
            {u.activo ? <Tag tono="ok">Activo</Tag> : <Tag>Desactivado</Tag>}
            <IcChevronDerecha size={16} />
          </button>
        ))}
      </div>
    )
    const seleccionado = sec.actual?.startsWith('u:') ? db.usuarios.find((u) => u.id === sec.actual!.slice(2)) : undefined
    const detalleUsuario = seleccionado && (
      <>
        <div className={`m-card usr-det${seleccionado.activo ? '' : ' off'}`}>
          <Avatar nombre={seleccionado.nombre} size={72} />
          <b>{seleccionado.nombre}{seleccionado.id === yo.id && <span className="m-yo">Tú</span>}</b>
          <span className="mono">{seleccionado.usuario}</span>
          {seleccionado.activo ? <Tag tono="ok">Activo</Tag> : <Tag>Desactivado</Tag>}
        </div>
        <div className="m-card m-list usr-datos">
          <div><span>Usuario</span><b className="mono">{seleccionado.usuario}</b></div>
          <div><span>Rol</span><b>{rolTexto[seleccionado.rol]}</b></div>
          <div><span>Estado</span><b>{seleccionado.activo ? 'Activo' : 'Desactivado'}</b></div>
          {seleccionado.creadoEn && <div><span>Registrado</span><b>{fechaHora(seleccionado.creadoEn)}</b></div>}
          <div><span>Último ingreso</span><b>{seleccionado.ultimoIngreso ? fechaHora(seleccionado.ultimoIngreso) : 'Nunca'}</b></div>
          <div><span>Contraseña</span><b>{seleccionado.debeCambiarPassword ? 'Temporal: la cambia al ingresar' : 'Propia'}</b></div>
        </div>
        {seleccionado.id !== yo.id && seleccionado.rol !== 'administrador'
          ? (
            <button type="button" className={`b ${seleccionado.activo ? 's m-peligro' : 'p'} m-full`} style={{ marginTop: 14 }} onClick={() => alternar(seleccionado)}>
              {seleccionado.activo ? 'Desactivar usuario' : 'Activar usuario'}
            </button>
          )
          : <p className="mu" style={{ marginTop: 12, fontSize: 13 }}>{seleccionado.id === yo.id ? 'No puedes desactivar tu propia cuenta.' : 'El administrador no se puede desactivar.'}</p>}
      </>
    )
    const vencimientos = (
      <div className="m-card m-list">
        {ajustes.map(([etiqueta, nota, clave, unidad]) => (
          <label key={etiqueta} className="m-ajuste">
            <span className="m-ajuste-tx">
              {etiqueta}
              {nota && <small>Fija por la regla del INVIMA</small>}
            </span>
            <span className="m-ajuste-v">
              {clave
                ? <input className="num" inputMode="numeric" value={cfg[clave] as number} onChange={numero(clave)} aria-label={etiqueta} />
                : <b className="num">30</b>}
              <small>{unidad}</small>
            </span>
          </label>
        ))}
        <div style={{ padding: 14 }}>
          {nevera}
          {errorCfg && <div role="alert" className="msg ba" style={{ marginBottom: 12 }}><IcAlerta size={18} /><span>{errorCfg}</span></div>}
          <button type="button" className="b p m-full" onClick={() => void guardarCfg()}>Guardar cambios</button>
        </div>
      </div>
    )
    const secciones: Record<string, { titulo: string; detalle: string; contenido: React.ReactNode }> = {
      equipo: { titulo: 'Equipo', detalle: `${activos} activos · ${desactivados} desactivado${desactivados === 1 ? '' : 's'}`, contenido: equipo },
      crear: { titulo: 'Crear usuario', detalle: 'Deberá cambiar la contraseña al ingresar', contenido: <div className="m-card" style={{ padding: 16 }}>{formulario}</div> },
      vencimientos: { titulo: 'Vencimientos y avisos', detalle: 'Al cambiar un valor, las alertas se recalculan', contenido: vencimientos },
    }
    const abierta = detalleUsuario
      ? { titulo: seleccionado!.nombre, detalle: `${rolTexto[seleccionado!.rol]} · ${seleccionado!.activo ? 'Activo' : 'Desactivado'}`, contenido: detalleUsuario }
      : sec.actual ? secciones[sec.actual] : undefined
    return (
      <>
        {abierta ? (
          <>
            <CabeceraSeccion titulo={abierta.titulo} detalle={abierta.detalle} volver={sec.volver} />
            {abierta.contenido}
          </>
        ) : (
          <>
            <section className="m-hero">
              <h1>Usuarios y ajustes</h1>
              <p>Solo el administrador ve esta sección. Un usuario con movimientos se desactiva, nunca se borra.</p>
            </section>
            <MenuSecciones onElegir={sec.abrir} items={[
              { id: 'equipo', titulo: 'Equipo', detalle: `${activos} activos · ${desactivados} desactivado${desactivados === 1 ? '' : 's'}`, icono: <IcUsuarios /> },
              { id: 'crear', titulo: 'Crear usuario', detalle: 'Agrega a una persona al equipo', icono: <IcAjustes /> },
              { id: 'vencimientos', titulo: 'Vencimientos y avisos', detalle: `Aviso a ${cfg.diasAvisoVencimiento} días, plazos de cuarentena y stock`, icono: <IcCampana /> },
            ]} />
          </>
        )}
        <Snackbar open={!!msg} autoHideDuration={3500} onClose={() => setMsg(null)} message={msg} />
      </>
    )
  }

  return (
    <>
      <div className="hd">
        <div>
          <h1>Usuarios y ajustes</h1>
          <p>Solo el administrador ve esta sección. Un usuario con movimientos se desactiva, nunca se borra.</p>
        </div>
      </div>

      <div className="pn" style={{ overflow: 'hidden' }}>
        <div className="ph">
          <h2>Equipo</h2>
          <span className="mu" style={{ fontSize: 12.5 }}>{activos} activos · {desactivados} desactivado{desactivados === 1 ? '' : 's'}</span>
        </div>
        <div className="tbl">
          <table className="tarj">
            <thead>
              <tr><th>Persona</th><th>Rol</th><th>Estado</th><th>Último ingreso</th><th /></tr>
            </thead>
            <tbody>
              {db.usuarios.map((u) => (
                <tr key={u.id} style={u.activo ? undefined : { opacity: 0.6 }}>
                  <td>
                    <div className="pc">
                      <Avatar nombre={u.nombre} />
                      <div>
                        <b>{u.nombre}</b>
                        <small className="mono">{u.usuario}</small>
                      </div>
                    </div>
                  </td>
                  <td data-label="Rol">{rolTexto[u.rol]}</td>
                  <td>
                    {u.activo ? <Tag tono="ok">Activo</Tag> : <Tag>Desactivado</Tag>}
                    {u.debeCambiarPassword && u.activo && <> <Tag tono="wa">Contraseña temporal</Tag></>}
                  </td>
                  <td data-label="Último ingreso">{u.ultimoIngreso ? fechaHora(u.ultimoIngreso) : 'Nunca'}</td>
                  <td className="r">
                    {u.id !== yo.id && u.rol !== 'administrador' && (
                      <button
                        type="button"
                        className="b g sm"
                        onClick={() => alternar(u)}
                      >
                        {u.activo ? 'Desactivar' : 'Activar'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 20, alignItems: 'start' }}>
        <Panel titulo="Crear usuario">
          {formulario}
        </Panel>

        <div className="pn">
          <div className="ph">
            <div>
              <h2>Vencimientos y avisos</h2>
              <p>Al cambiar un valor, las alertas se recalculan</p>
            </div>
          </div>
          <div className="tbl">
            <table>
              <tbody>
                {ajustes.map(([etiqueta, nota, clave, unidad]) => (
                  <tr key={etiqueta}>
                    <td>{etiqueta} {nota}</td>
                    <td className="r">
                      {clave
                        ? <input className="num" inputMode="numeric" value={cfg[clave] as number} onChange={numero(clave)} aria-label={etiqueta} style={{ width: 64, textAlign: 'right', border: '1px solid var(--bd)', borderRadius: 6, height: 30, padding: '0 8px', font: 'inherit', fontWeight: 600 }} />
                        : <span className="num" style={{ fontWeight: 600 }}>30</span>}
                      {' '}<span className="mu">{unidad}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div style={{ padding: '12px 16px', borderTop: '1px solid var(--bd2)' }}>
            {nevera}
            {errorCfg && <div role="alert" className="msg ba" style={{ marginBottom: 12 }}><IcAlerta size={18} /><span>{errorCfg}</span></div>}
            <button type="button" className="b s" onClick={() => void guardarCfg()}>Guardar cambios</button>
          </div>
        </div>
      </div>

      <Snackbar open={!!msg} autoHideDuration={3500} onClose={() => setMsg(null)} message={msg} />
    </>
  )
}
