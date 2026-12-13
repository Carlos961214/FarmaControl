// Aviso flotante de nueva versión: la app busca actualizaciones al abrirse, al volver a primer plano y cada 30 minutos.
// Cuando hay una lista, avisa y se aplica al tocar «Actualizar» (no recarga sola para no cortar una venta en curso).
import { useEffect } from 'react'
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
  useEffect(() => {
    if (hay) navigator.vibrate?.(20)
  }, [hay])
  if (!hay) return null
  // La biblioteca recarga sola, pero se asegura: al cambiar de versión se recarga una sola vez
  const aplicar = () => {
    let listo = false
    navigator.serviceWorker?.addEventListener('controllerchange', () => { if (!listo) { listo = true; window.location.reload() } })
    void updateServiceWorker(true)
  }
  return (
    <div className="pwa-act" role="alert" aria-live="assertive">
      <div className="pwa-act-tx">
        <b>Hay una versión nueva</b>
        <span>Actualiza para tener lo último de FarmaControl.</span>
      </div>
      <button type="button" className="pwa-act-ok" onClick={aplicar}>Actualizar</button>
      <button type="button" className="pwa-act-no" aria-label="Más tarde" onClick={() => setHay(false)}>Luego</button>
    </div>
  )
}
