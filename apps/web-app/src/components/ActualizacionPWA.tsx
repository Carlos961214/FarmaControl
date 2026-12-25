// Aviso flotante de nueva versión: la app busca actualizaciones al abrirse, al volver a primer plano y cada 30 minutos.
// Cuando hay una lista, avisa y se aplica al tocar «Actualizar» (no recarga sola para no cortar una venta en curso).
import { useEffect, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'

const CADA = 30 * 60 * 1000

export default function ActualizacionPWA() {
  const { needRefresh: [hay, setHay], updateServiceWorker } = useRegisterSW({
    onRegisteredSW(_url, reg) {
      if (!reg) return
      const buscar = () => { if (navigator.onLine) void reg.update().catch(() => undefined) }
      window.setInterval(buscar, CADA)
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') buscar() })
      window.addEventListener('online', buscar)
    },
  })
  const [actualizando, setActualizando] = useState(false)
  useEffect(() => {
    if (hay) navigator.vibrate?.(20)
  }, [hay])
  if (!hay) return null
  // La biblioteca recarga sola, pero se asegura: al cambiar de versión se recarga una sola vez
  const aplicar = () => {
    setActualizando(true)
    let listo = false
    const recargar = () => { if (!listo) { listo = true; window.location.reload() } }
    navigator.serviceWorker?.addEventListener('controllerchange', recargar)
    // Si el cambio no llega, se recarga igual para no dejar la pantalla bloqueada
    window.setTimeout(recargar, 10_000)
    void updateServiceWorker(true)
  }
  const flecha = (
    <i aria-hidden="true">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 19V6M6 11l6-6 6 6" /></svg>
    </i>
  )
  if (actualizando) {
    return (
      <div className="pwa-velo">
        <div className="pwa-act cargando" role="alertdialog" aria-modal="true" aria-label="Actualizando">
          {flecha}
          <div className="pwa-act-tx">
            <b>Actualizando…</b>
            <span>La app se abre sola al terminar.</span>
          </div>
          <div className="pwa-barra" aria-hidden="true"><span /></div>
        </div>
      </div>
    )
  }
  return (
    <div className="pwa-act" role="alert" aria-live="assertive">
      {flecha}
      <div className="pwa-act-tx">
        <b>Versión nueva</b>
        <span>Ya está lista</span>
      </div>
      <button type="button" className="pwa-act-ok" onClick={aplicar}>Actualizar</button>
      <button type="button" className="pwa-act-no" aria-label="Más tarde" onClick={() => setHay(false)}>×</button>
    </div>
  )
}
