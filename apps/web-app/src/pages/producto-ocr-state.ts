import type {
  DatosProductoAnalizado,
  PrincipioEnProducto,
  UnidadContenido,
} from '../api/types'

export interface CamposProductoOCR {
  nombreComercial: string
  formaId: string
  presentacionId: string
  contenido: string
  contenidoUnidad: UnidadContenido | null
  laboratorio: string
  registroInvima: string
  invimaVigente: boolean | null
  ean: string
}

export function cambiosFormularioOCR(
  actual: CamposProductoOCR,
  resultado: DatosProductoAnalizado,
  edicion: boolean,
): Partial<CamposProductoOCR> {
  const cambios: Partial<CamposProductoOCR> = {}
  const formaId =
    resultado.relaciones_catalogo.forma_farmaceutica.coincidencias[0]?.id
  const presentacionId =
    resultado.relaciones_catalogo.presentacion.coincidencias[0]?.id

  if (resultado.nombre_comercial !== null || !edicion) {
    cambios.nombreComercial = resultado.nombre_comercial ?? ''
  }
  if (formaId || !edicion) cambios.formaId = formaId ?? ''
  if (presentacionId || !edicion) cambios.presentacionId = presentacionId ?? ''
  if (resultado.contenido !== null || !edicion) {
    cambios.contenido =
      resultado.contenido === null ? '' : String(resultado.contenido)
  }
  if (resultado.contenido_unidad !== null || !edicion) {
    cambios.contenidoUnidad = resultado.contenido_unidad
  }
  if (resultado.laboratorio !== null || !edicion) {
    cambios.laboratorio = resultado.laboratorio ?? ''
  }
  if (resultado.registro_invima !== null || !edicion) {
    cambios.registroInvima = resultado.registro_invima ?? ''
    if (
      edicion &&
      resultado.registro_invima !== null &&
      resultado.registro_invima.trim().toUpperCase() !==
        actual.registroInvima.trim().toUpperCase()
    ) {
      cambios.invimaVigente = null
    }
  }
  if (resultado.ean !== null || !edicion) {
    cambios.ean = resultado.ean ?? ''
  }
  if (!edicion) cambios.invimaVigente = null
  return cambios
}

export function principiosFormularioOCR(
  actuales: PrincipioEnProducto[],
  resultado: DatosProductoAnalizado,
  edicion: boolean,
): PrincipioEnProducto[] {
  if (edicion) return actuales
  const detectados = resultado.principios_activos
    .filter(
      (principio) =>
        principio.nombre !== null &&
        principio.concentracion !== null &&
        principio.unidad !== null,
    )
    .map((principio) => ({
      nombre: principio.nombre!,
      concentracion: principio.concentracion!,
      unidad: principio.unidad!,
    }))
  return detectados.length
    ? detectados
    : [{ nombre: '', concentracion: 0, unidad: 'mg' }]
}

export function puedeGuardarTrasOCR(
  datosValidos: boolean,
  analisisOCR: boolean,
  revisadoOCR: boolean,
): boolean {
  return datosValidos && (!analisisOCR || revisadoOCR)
}
