// Aviso de conexión: sin internet la app sigue vendiendo y recibiendo mercancía; lo hecho queda guardado en el
// teléfono y se envía solo al volver la señal. Aquí se ve cuántas cosas esperan y cuáles el servidor rechazó.
import { useEffect, useState } from 'react'
import * as api from '../api/store'

function useEnLinea(): boolean {
  const [enLinea, setEnLinea] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine))
  useEffect(() => {
    const si = () => setEnLinea(true)
    const no = () => setEnLinea(false)
    window.addEventListener('online', si)
    window.addEventListener('offline', no)
    return () => {
      window.removeEventListener('online', si)
      window.removeEventListener('offline', no)
    }
  }, [])
  return enLinea
}

export default function EstadoConexion() {
  const enLinea = useEnLinea()
  const pendientes = api.usePendientes()
  const esperando = pendientes.filter((p) => p.estado === 'pendiente')
  const rechazadas = pendientes.filter((p) => p.estado === 'rechazada')
  const [enviando, setEnviando] = useState(false)
  if (enLinea && !pendientes.length) return null

  const enviar = async () => {
    setEnviando(true)
    try { await api.enviarPendientes() } finally { setEnviando(false) }
  }

  return (
    <div className="conex" role="status" aria-live="polite">
      {!enLinea && (
        <div className="conex-f off">
          <b>Sin internet</b>
          <span>Puedes seguir vendiendo y recibiendo mercancía. Todo se guarda en el teléfono y se envía solo al volver la señal.</span>
        </div>
      )}
      {esperando.length > 0 && (
        <div className="conex-f pen">
          <b>{esperando.length} {esperando.length === 1 ? 'pendiente' : 'pendientes'} por enviar</b>
          <span>{esperando.map((p) => p.resumen).slice(0, 2).join(' · ')}{esperando.length > 2 ? ' …' : ''}</span>
          {enLinea && (
            <button type="button" onClick={() => void enviar()} disabled={enviando}>{enviando ? 'Enviando…' : 'Enviar ahora'}</button>
          )}
        </div>
      )}
      {rechazadas.map((p) => (
        <div key={p.id} className="conex-f mal">
          <b>No se pudo registrar</b>
          <span>{p.resumen}. {p.error}</span>
          <button type="button" onClick={() => api.descartarPendiente(p.id)}>Entendido</button>
        </div>
      ))}
    </div>
  )
}
