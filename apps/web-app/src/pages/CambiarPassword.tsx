import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { Encabezado, Tarjeta } from '../components/diseno'
import { ApiError } from '../api/types'

/** Primer ingreso (o contraseña restablecida): hay que poner una propia antes de usar la app. */
export default function CambiarPassword() {
  const { usuario, cambiarPassword, salir } = useAuth()
  const nav = useNavigate()
  const [actual, setActual] = useState('')
  const [nueva, setNueva] = useState('')
  const [repetida, setRepetida] = useState('')
  const [ver, setVer] = useState(false)
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)

  const corta = nueva.length > 0 && nueva.length < 8
  const igual = nueva.length > 0 && nueva === actual
  const distinta = repetida.length > 0 && repetida !== nueva
  const listo = !!actual && nueva.length >= 8 && !igual && nueva === repetida

  const guardar = async (e: FormEvent) => {
    e.preventDefault()
    if (!listo || guardando) return
    setGuardando(true)
    setError('')
    try {
      await cambiarPassword(actual, nueva)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo cambiar. Intenta de nuevo.')
      setGuardando(false)
    }
  }

  const campo = (etiqueta: string, valor: string, poner: (v: string) => void, autoComplete: string, fallo: string) => (
    <div>
      <label className="d-campo">{etiqueta}
        <input type={ver ? 'text' : 'password'} value={valor} onChange={(e) => poner(e.target.value)} autoComplete={autoComplete}
          aria-invalid={!!fallo} autoCapitalize="none" autoCorrect="off" spellCheck={false} />
      </label>
      {fallo && <span role="status" className="d-fallo">{fallo}</span>}
    </div>
  )

  return (
    <main className="d-clave">
      <form className="d-640 d-pila" onSubmit={guardar} noValidate>
        <Encabezado titulo="Crea tu contraseña" bajada="Reemplaza la contraseña temporal que te dieron." />
        <div className="solo-movil">
          <h1>Crea tu contraseña</h1>
          <p className="d-gris">Reemplaza la contraseña temporal que te dieron.</p>
        </div>
        <Tarjeta>
          <input type="text" name="username" autoComplete="username" value={usuario?.usuario ?? ''} readOnly hidden />
          {campo('Contraseña temporal', actual, setActual, 'current-password', '')}
          {campo('Contraseña nueva', nueva, setNueva, 'new-password', corta ? 'Usa mínimo 8 caracteres.' : igual ? 'Debe ser distinta de la temporal.' : '')}
          {campo('Repite la nueva', repetida, setRepetida, 'new-password', distinta ? 'No coincide con la anterior.' : '')}
          <label className="d-check-linea">
            <input type="checkbox" checked={ver} onChange={(e) => setVer(e.target.checked)} />
            Mostrar contraseñas
          </label>
          {error && <div role="alert" className="msg ba"><span>{error}</span></div>}
          <button type="submit" className="d-bt p g ancho" disabled={!listo || guardando}>{guardando ? 'Guardando…' : 'Guardar y entrar'}</button>
        </Tarjeta>
        <button type="button" className="d-bt t ancho" onClick={() => { salir(); nav('/ingreso') }}>Cerrar sesión</button>
      </form>
    </main>
  )
}
