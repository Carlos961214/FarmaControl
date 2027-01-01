import { useState } from 'react'
import * as api from '../api/store'
import { asignarSedes, type Sede } from '../api/sedes'
import type { ApiError, Rol, Usuario } from '../api/types'
import { fotoPerfil } from '../utils/fotoPerfil'
import { Avatar } from './Avatar'
import { Filtros, Tarjeta } from './diseno'
import { IcAlerta, IcCamara } from './iconos'
import { apilar } from './pila'

interface Props {
  persona: Usuario
  correo: string
  foto: string
  /** El administrador edita su correo; su rol y contraseña no se cambian desde aquí */
  soyYo: boolean
  sedes: Sede[]
  alCambiarSedes: (s: Sede[]) => void
  cerrar: () => void
}

export function EditarUsuario({ persona, correo, foto, soyYo, sedes, alCambiarSedes, cerrar }: Props) {
  const activas = sedes.filter((s) => s.activa)
  const antes = activas.filter((s) => s.usuarios.includes(persona.id)).map((s) => s.id)
  const [rol, setRol] = useState<Rol>(persona.rol)
  const [mail, setMail] = useState<string | null>(null)
  const [nuevaFoto, setNuevaFoto] = useState<string | null>(null)
  const [clave, setClave] = useState('')
  const [ver, setVer] = useState(false)
  const [elegidas, setElegidas] = useState<string[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const esAdmin = persona.rol === 'administrador'
  const marcadas = elegidas ?? antes
  const nuevoCorreo = mail ?? correo
  const cambiaSedes = !esAdmin && elegidas !== null && [...elegidas].sort().join() !== [...antes].sort().join()
  const fotoVista = nuevaFoto ?? foto
  const elegirFoto = async (archivo?: File) => {
    if (!archivo) return
    setError(null)
    try {
      setNuevaFoto(await fotoPerfil(archivo))
    } catch {
      setError('No pudimos leer esa imagen. Elige otra.')
    }
  }
  const cambios = {
    ...(fotoVista !== foto && { foto: fotoVista }),
    ...(rol !== persona.rol && { rol }),
    ...(nuevoCorreo.trim() !== correo && { correo: nuevoCorreo.trim() }),
    ...(clave && { passwordTemporal: clave }),
  }
  const hay = Object.keys(cambios).length > 0 || cambiaSedes
  const claveCorta = !!clave && clave.length < 8

  const guardar = async () => {
    setError(null)
    setGuardando(true)
    try {
      if (cambiaSedes) alCambiarSedes(await asignarSedes(persona.id, marcadas))
      if (Object.keys(cambios).length) await api.editarUsuario(persona.id, cambios)
      apilar(`Cambios de ${persona.nombre} guardados.`)
      cerrar()
    } catch (e) {
      setError((e as ApiError).message)
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Tarjeta className="d-640">
      <div className="foto-editar">
        <Avatar nombre={persona.nombre} foto={fotoVista} />
        <div>
          <strong>{persona.nombre}</strong>
          <span className="d-gris">Ingresa con el usuario {persona.usuario}</span>
          <div className="foto-acciones">
            <label className="d-bt">
              <IcCamara size={18} />{fotoVista ? 'Cambiar foto' : 'Agregar foto'}
              <input type="file" accept="image/*" className="solo-lector" onChange={(e) => { void elegirFoto(e.target.files?.[0]); e.target.value = '' }} />
            </label>
            {fotoVista && <button type="button" className="d-enlace ver-clave" onClick={() => setNuevaFoto('')}>Quitar</button>}
          </div>
        </div>
      </div>
      {!esAdmin && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <strong style={{ fontWeight: 600 }}>Rol</strong>
          <Filtros etiqueta="Rol" opciones={[['auxiliar', 'Auxiliar'], ['regente', 'Regente']]} valor={rol} elegir={(r) => setRol(r as Rol)} />
        </div>
      )}
      <label className="d-campo">Correo<input type="email" inputMode="email" autoCapitalize="none" autoComplete="off" placeholder="nombre@correo.com" value={nuevoCorreo} onChange={(e) => setMail(e.target.value)} /></label>
      {esAdmin ? <span className="d-gris">El administrador ve todas las sedes.</span> : (
        <div className="ajustes-cel">
          <strong style={{ fontWeight: 600 }}>Sedes en las que trabaja</strong>
          {activas.map((s) => (
            <label key={s.id}>
              {s.nombre}
              <button type="button" role="switch" aria-checked={marcadas.includes(s.id)} className="d-sw" onClick={() => setElegidas(marcadas.includes(s.id) ? marcadas.filter((x) => x !== s.id) : [...marcadas, s.id])}><span /></button>
            </label>
          ))}
        </div>
      )}
      {!soyYo && (
        <>
          <label className="d-campo">Nueva contraseña temporal
            <input type={ver ? 'text' : 'password'} autoComplete="new-password" placeholder="Déjala vacía para no cambiarla" value={clave} onChange={(e) => setClave(e.target.value)} />
          </label>
          <button type="button" className="d-enlace ver-clave" onClick={() => setVer(!ver)}>{ver ? 'Ocultar contraseña' : 'Mostrar contraseña'}</button>
          <span className="d-gris">Mínimo 8 caracteres. Tendrá que cambiarla al ingresar.</span>
        </>
      )}
      {!esAdmin && marcadas.length === 0 && <div role="alert" className="msg ba"><IcAlerta size={18} /><span>Elige al menos una sede.</span></div>}
      {error && <div role="alert" className="msg ba"><IcAlerta size={18} /><span>{error}</span></div>}
      <button type="button" className="d-bt p g ancho" disabled={!hay || guardando || claveCorta || (!esAdmin && marcadas.length === 0)} onClick={() => void guardar()}>{guardando ? 'Guardando…' : 'Guardar cambios'}</button>
    </Tarjeta>
  )
}
