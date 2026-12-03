// Tipos del dominio. Siguen los esquemas de docs/openapi.yaml.

export type Rol = 'auxiliar' | 'regente' | 'administrador'
export type MedioPago = 'efectivo' | 'tarjeta' | 'transferencia'
export type TipoMovimiento = 'entrada' | 'salida' | 'ajuste' | 'devolucion'
export type EstadoLote = 'disponible' | 'cuarentena' | 'vencido' | 'devuelto' | 'agotado'
export type MotivoApagado = 'retiro_laboratorio' | 'alerta_sanitaria' | 'revision_calidad' | 'otro'
export type MotivoAjuste = 'faltante_conteo' | 'caja_danada' | 'error_registro' | 'sobrante_conteo'

export interface Usuario {
  id: string
  nombre: string
  usuario: string
  rol: Rol
  activo: boolean
  debeCambiarPassword: boolean
  ultimoIngreso: string | null
}

export type UnidadContenido = 'und' | 'ml' | 'g'

/** Forma farmacéutica o presentación (empaque) que el regente puede crear. */
export interface ItemCatalogo {
  id: string
  nombre: string
  activo: boolean
}

export interface PrincipioEnProducto {
  nombre: string
  concentracion: number
  unidad: string
}

export interface EvidenciaReconocimiento<T> {
  valor: T | null
  texto_original: string | null
  fuente: 'ocr' | 'codigo_barras' | 'catalogo' | null
  confianza: number | null
  estado: 'leido' | 'pendiente_revision' | 'verificado' | 'no_reconocido'
  bounding_box: { x?: number; y?: number }[] | null
}

export interface DatosProductoAnalizado {
  nombre_comercial: string | null
  forma_farmaceutica: string | null
  presentacion: string | null
  contenido: number | null
  contenido_unidad: UnidadContenido | null
  principios_activos: {
    nombre: string | null
    concentracion: number | null
    unidad: string | null
  }[]
  laboratorio: string | null
  registro_invima: string | null
  ean: string | null
  relaciones_catalogo: {
    forma_farmaceutica: { coincidencias: ItemCatalogo[]; sugerencia: string | null }
    presentacion: { coincidencias: ItemCatalogo[]; sugerencia: string | null }
    principios_activos: { coincidencias: { id: string; nombre: string }[]; sugerencia: string | null }[]
  }
  evidencia_campos: {
    nombre_comercial: EvidenciaReconocimiento<string>
    forma_farmaceutica: EvidenciaReconocimiento<string>
    presentacion: EvidenciaReconocimiento<string>
    contenido: EvidenciaReconocimiento<number>
    contenido_unidad: EvidenciaReconocimiento<UnidadContenido>
    principios_activos: EvidenciaReconocimiento<{
      nombre: string | null
      concentracion: number | null
      unidad: string | null
    }>[]
    laboratorio: EvidenciaReconocimiento<string>
    registro_invima: EvidenciaReconocimiento<string>
    ean: EvidenciaReconocimiento<string>
  }
  ocr: {
    proveedor: 'gemini'
    fotos: { texto: string; anotacion?: unknown }[]
  }
}

export interface Producto {
  id: string
  nombreComercial: string
  formaId: string
  presentacionId: string
  contenido: number // unidades, ml o g que trae el empaque
  contenidoUnidad: UnidadContenido
  laboratorio: string
  registroInvima: string
  invimaVigente: boolean
  ean: string
  stockMinimo: number
  precioVenta: number
  aLaVenta: boolean
  motivoApagado: MotivoApagado | null
  imagenUrl: string | null
  activo: boolean
  principios: PrincipioEnProducto[]
}

export interface Stock {
  disponibles: number
  enCuarentena: number
  total: number
}

export interface Lote {
  id: string
  productoId: string
  codigo: string
  fechaVencimiento: string // YYYY-MM-DD
  cantidad: number
  estado: EstadoLote
  cuarentenaDesde: string | null
  separadoEn: string | null
  separadoPor: string | null
  retenido: boolean
}

export interface Movimiento {
  id: string
  fecha: string // ISO
  tipo: TipoMovimiento
  loteId: string
  cantidad: number
  saldoLote: number
  documento: string | null
  motivo: string | null
  usuarioId: string
  ventaId?: string | null
}

export interface VentaDetalle {
  productoId: string
  loteId: string
  cantidad: number
  precioUnitario: number
  subtotal: number
}

export interface Venta {
  id: string
  numero: number
  fecha: string
  usuarioId: string
  medioPago: MedioPago
  total: number
  detalles: VentaDetalle[]
}

export interface Devolucion {
  id: string
  fecha: string
  loteId: string
  destino: 'proveedor' | 'bodega'
  documentoSoporte: string
  cantidad: number
  usuarioId: string
}

export interface Faltante {
  id: string
  loteId: string
  reportadoPor: string
  reportadoEn: string
  estado: 'abierto' | 'resuelto'
}

export interface Incidente {
  id: string
  loteId: string
  abiertoEn: string
  estado: 'abierto' | 'cerrado'
  acta: string | null
}

export type TipoNotificacion =
  | 'vence_pronto' | 'cuarentena' | 'sin_separar' | 'devolucion_pendiente'
  | 'vencido' | 'stock_bajo' | 'sin_stock' | 'faltante'

export interface Notificacion {
  id: string
  tipo: TipoNotificacion
  rolDestino: Rol
  titulo: string
  detalle: string
  creadaEn: string
  leidaPor: string[]
}

export interface Configuracion {
  nombreDrogueria: string
  diasAvisoVencimiento: number
  diasCuarentena: number
  diasPlazoSeparacion: number
  diasEscalarAdmin: number
  stockMinimoDefecto: number
}

export class ApiError extends Error {
  statusCode: number
  codigo: string

  constructor(statusCode: number, codigo: string, mensaje: string) {
    super(mensaje)
    this.statusCode = statusCode
    this.codigo = codigo
  }
}

export type ConfianzaLectura = 'alta' | 'media' | 'baja'

/** Lectura del lote y del vencimiento impresos en la caja (POST /entradas/leer-lote). */
export interface LecturaLote {
  transcripcion: string
  lotes: { valor: string; confianza: ConfianzaLectura }[]
  vencimientos: { texto: string; fecha: string; solo_mes: boolean; confianza: ConfianzaLectura }[]
}
