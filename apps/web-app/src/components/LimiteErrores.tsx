import { Component, type ErrorInfo, type ReactNode } from 'react'

const ES_CARGA = /dynamically imported module|Importing a module script failed|Loading chunk|ChunkLoadError/i

/** Evita la pantalla en blanco: si una pantalla falla, muestra un aviso y deja reintentar. */
export default class LimiteErrores extends Component<{ children: ReactNode; clave: string }, { error: Error | null }> {
  state = { error: null as Error | null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('PantallaError', error.message, info.componentStack?.split('\n')[1]?.trim())
    // Tras publicar una versión nueva, los archivos viejos ya no existen: se recarga una sola vez para traer los nuevos
    if (ES_CARGA.test(error.message)) {
      try {
        if (sessionStorage.getItem('farmacontrol.recarga') !== '1') {
          sessionStorage.setItem('farmacontrol.recarga', '1')
          window.location.reload()
        }
      } catch { /* sin almacenamiento */ }
    }
  }

  componentDidUpdate(prev: { clave: string }) {
    // Al cambiar de pantalla se vuelve a intentar
    if (this.state.error && prev.clave !== this.props.clave) this.setState({ error: null })
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div role="alert" style={{ display: 'grid', placeItems: 'center', gap: 14, padding: '64px 24px', textAlign: 'center', color: 'var(--tx)' }}>
        <div style={{ fontSize: 18, fontWeight: 700 }}>Esta pantalla no pudo cargarse</div>
        <div style={{ fontSize: 14, color: 'var(--mu)', maxWidth: 320 }}>Puede ser la conexión o una actualización reciente. Tus datos están a salvo.</div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
          <button type="button" className="b p" onClick={() => { try { sessionStorage.removeItem('farmacontrol.recarga') } catch { /* nada */ } window.location.reload() }}>Reintentar</button>
          <a className="b g" href="/">Ir al inicio</a>
        </div>
      </div>
    )
  }
}
