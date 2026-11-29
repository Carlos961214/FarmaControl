import { useState, type ChangeEvent } from 'react'
import { Snackbar } from '@mui/material'
import { useUsuario } from '../auth/AuthContext'
import * as api from '../api/store'
import { ApiError, type Rol } from '../api/types'
import { Avatar, Panel, Tag } from '../components/ui'
import { IcAlerta } from '../components/iconos'
import { fechaHora } from '../utils/formato'

const rolTexto: Record<Rol, string> = { auxiliar: 'Auxiliar', regente: 'Regente', administrador: 'Administrador' }

export default function Usuarios() {
  const yo = useUsuario()
  const db = api.useDb()
  const [nuevo, setNuevo] = useState({ nombre: '', usuario: '', rol: 'auxiliar' as Rol, passwordTemporal: '' })
  const [error, setError] = useState<string | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [cfg, setCfg] = useState(() => ({ ...db.configuracion }))
  const [errorCfg, setErrorCfg] = useState<string | null>(null)

  const activos = db.usuarios.filter((u) => u.activo).length
  const desactivados = db.usuarios.length - activos
  const duplicado = db.usuarios.some((u) => u.usuario === nuevo.usuario.trim().toLowerCase())
  const puedeCrear = !!nuevo.nombre && !!nuevo.usuario && !duplicado && nuevo.passwordTemporal.length >= 8

  const crear = async () => {
    if (!puedeCrear) return
    setError(null)
    try {
      await api.crearUsuario(nuevo)
      setMsg(`Usuario ${nuevo.usuario} creado. Deberá cambiar la contraseña al ingresar.`)
      setNuevo({ nombre: '', usuario: '', rol: 'auxiliar', passwordTemporal: '' })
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
                        onClick={() => {
                          void api.cambiarActivo(u.id, !u.activo)
                            .then(() => setMsg(`${u.nombre} ${u.activo ? 'desactivado' : 'activado'}.`))
                            .catch((e: unknown) => setMsg((e as ApiError).message))
                        }}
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
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <label className="fl">
              Nombre completo
              <input type="text" placeholder="Nombre y apellidos" value={nuevo.nombre} onChange={(e) => setNuevo({ ...nuevo, nombre: e.target.value })} />
            </label>
            <div className="g2" style={{ gridTemplateColumns: '1fr 1fr' }}>
              <label className={duplicado ? 'fl err' : 'fl'}>
                Usuario
                <input className="mono" type="text" value={nuevo.usuario} onChange={(e) => setNuevo({ ...nuevo, usuario: e.target.value.toLowerCase().replace(/\s/g, '') })} />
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
              <input type="password" value={nuevo.passwordTemporal} onChange={(e) => setNuevo({ ...nuevo, passwordTemporal: e.target.value })} />
              <span className="h">Mínimo 8 caracteres. Se cambia en el primer ingreso.</span>
            </label>
            {error && <div role="alert" className="msg ba"><IcAlerta size={18} /><span>{error}</span></div>}
            <button type="button" className={`b ${puedeCrear ? 'p' : 'off'}`} style={{ alignSelf: 'flex-start' }} onClick={() => void crear()}>Crear usuario</button>
          </div>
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
                        ? <input className="num" value={cfg[clave] as number} onChange={numero(clave)} aria-label={etiqueta} style={{ width: 64, textAlign: 'right', border: '1px solid var(--bd)', borderRadius: 6, height: 30, padding: '0 8px', font: 'inherit', fontWeight: 600 }} />
                        : <span className="num" style={{ fontWeight: 600 }}>30</span>}
                      {' '}<span className="mu">{unidad}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div style={{ padding: '12px 16px', borderTop: '1px solid var(--bd2)' }}>
            {errorCfg && <div role="alert" className="msg ba" style={{ marginBottom: 12 }}><IcAlerta size={18} /><span>{errorCfg}</span></div>}
            <button type="button" className="b s" onClick={() => void guardarCfg()}>Guardar cambios</button>
          </div>
        </div>
      </div>

      <Snackbar open={!!msg} autoHideDuration={3500} onClose={() => setMsg(null)} message={msg} />
    </>
  )
}
