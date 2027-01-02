import { useState, type InputHTMLAttributes } from 'react'
import * as api from '../api/store'
import type { ApiError, Ficha, Rol, Usuario } from '../api/types'
import { fotoPerfil } from '../utils/fotoPerfil'
import { Avatar } from './Avatar'
import { Filtros, Tarjeta } from './diseno'
import { IcAlerta, IcCamara } from './iconos'
import { apilar } from './pila'

interface Props {
  persona: Usuario
  correo: string
  foto: string
  ficha: Ficha
  /** El administrador edita su correo; su rol y contraseña no se cambian desde aquí */
  soyYo: boolean
  cerrar: () => void
}

export function EditarUsuario({ persona, correo, foto, ficha, soyYo, cerrar }: Props) {
  const [rol, setRol] = useState<Rol>(persona.rol)
  const [mail, setMail] = useState<string | null>(null)
  const [nuevaFoto, setNuevaFoto] = useState<string | null>(null)
  const [datos, setDatos] = useState<Ficha>({})
  const [clave, setClave] = useState('')
  const [ver, setVer] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const esAdmin = persona.rol === 'administrador'
  const nuevoCorreo = mail ?? correo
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
  const valor = (k: keyof Ficha) => datos[k] ?? ficha[k] ?? ''
  const cambiaFicha = (Object.keys(datos) as (keyof Ficha)[]).some((k) => (datos[k] ?? '').trim() !== (ficha[k] ?? ''))
  const campo = (k: keyof Ficha, etiqueta: string, extra: InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="d-campo">{etiqueta}<input maxLength={80} autoComplete="off" {...extra} value={valor(k)} onChange={(e) => setDatos((d) => ({ ...d, [k]: e.target.value }))} /></label>
  )
  const cambios = {
    ...(cambiaFicha && { ficha: { ...ficha, ...datos } }),
    ...(fotoVista !== foto && { foto: fotoVista }),
    ...(rol !== persona.rol && { rol }),
    ...(nuevoCorreo.trim() !== correo && { correo: nuevoCorreo.trim() }),
    ...(clave && { passwordTemporal: clave }),
  }
  const hay = Object.keys(cambios).length > 0
  const claveCorta = !!clave && clave.length < 8

  const guardar = async () => {
    setError(null)
    setGuardando(true)
    try {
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
      <fieldset className="datos-carnet">
        <legend>Datos del carnet</legend>
        <p className="d-gris">Son datos personales: pide la autorización de la persona antes de guardarlos.</p>
        {campo('cedula', 'Cédula', { inputMode: 'numeric' })}
        {campo('nacimiento', 'Fecha de nacimiento', { type: 'date' })}
        <label className="d-campo">Tipo de sangre
          <select value={valor('rh')} onChange={(e) => setDatos((d) => ({ ...d, rh: e.target.value }))}>
            <option value="">Sin registrar</option>
            {['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'].map((r) => <option key={r}>{r}</option>)}
          </select>
        </label>
        {campo('celular', 'Celular', { type: 'tel' })}
        {campo('eps', 'EPS')}
        {campo('arl', 'ARL')}
        {campo('ingreso', 'Fecha de ingreso', { type: 'date' })}
        {campo('emergenciaNombre', 'Contacto de emergencia', { placeholder: 'Nombre y parentesco' })}
        {campo('emergenciaCelular', 'Celular de emergencia', { type: 'tel' })}
      </fieldset>
      {!soyYo && (
        <>
          <label className="d-campo">Nueva contraseña temporal
            <input type={ver ? 'text' : 'password'} autoComplete="new-password" placeholder="Déjala vacía para no cambiarla" value={clave} onChange={(e) => setClave(e.target.value)} />
          </label>
          <button type="button" className="d-enlace ver-clave" onClick={() => setVer(!ver)}>{ver ? 'Ocultar contraseña' : 'Mostrar contraseña'}</button>
          <span className="d-gris">Mínimo 8 caracteres. Tendrá que cambiarla al ingresar.</span>
        </>
      )}
      {error && <div role="alert" className="msg ba"><IcAlerta size={18} /><span>{error}</span></div>}
      <button type="button" className="d-bt p g ancho" disabled={!hay || guardando || claveCorta} onClick={() => void guardar()}>{guardando ? 'Guardando…' : 'Guardar cambios'}</button>
    </Tarjeta>
  )
}
