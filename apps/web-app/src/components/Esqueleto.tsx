// Esqueleto de carga: la forma de la pantalla con un brillo suave, en vez de un texto «Cargando…».
export function PantallaCarga({ etiqueta = 'Cargando' }: { etiqueta?: string }) {
  return (
    <div role="status" aria-label={etiqueta} className="esq-pantalla">
      <div className="esq-barra"><i className="skel esq-logo" /><i className="skel esq-linea" style={{ width: 120 }} /><span style={{ flex: 1 }} /><i className="skel esq-redondo" /><i className="skel esq-redondo" /></div>
      <div className="esq-cuerpo">
        <i className="skel esq-linea" style={{ width: '58%', height: 30 }} />
        <i className="skel esq-linea" style={{ width: '82%' }} />
        <i className="skel esq-tarjeta" />
        <i className="skel esq-tarjeta" />
        <i className="skel esq-tarjeta corta" />
      </div>
    </div>
  )
}
