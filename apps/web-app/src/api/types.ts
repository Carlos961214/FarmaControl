// Tipos del dominio. Siguen los esquemas de docs/openapi.yaml.

export type Rol = 'auxiliar' | 'regente' | 'administrador'
export type MedioPago = 'efectivo' | 'tarjeta' | 'transferencia'
export type TipoMovimiento = 'entrada' | 'salida' | 'ajuste' | 'devolucion'
export type EstadoLote = 'disponible' | 'cuarentena' | 'vencido' | 'devuelto' | 'agotado'
export type MotivoApagado = 'retiro_laboratorio' | 'alerta_sanitaria' | 'revision_calidad' | 'otro'

/** Datos del carnet; solo los recibe el administrador */
export type Ficha = Partial<Record<'cedula' | 'nacimiento' | 'rh' | 'celular' | 'eps' | 'arl' | 'ingreso' | 'emergenciaNombre' | 'emergenciaCelular', string>>

export interface Usuario {
  id: string
  nombre: string
  usuario: string
  rol: Rol
  activo: boolean
  debeCambiarPassword: boolean
  ultimoIngreso: string | null
  /** Cuándo se registró (puede faltar en datos guardados antes) */
  creadoEn?: string | null
  /** Solo lo recibe el administrador */
  correo?: string | null
  foto?: string | null
  ficha?: Ficha | null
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

export interface Estante {
  id: string
  nombre: string
  niveles: number
  puestos: number
}

/** Nivel contado desde abajo y puesto desde la izquierda. */
export interface Ubicacion { estanteId: string; nivel: number; puesto: number }

export interface Producto {
  ubicacion?: Ubicacion | null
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
  /** Otros códigos de barras del mismo producto (p. ej. otra presentación del empaque) */
  eansExtra?: string[]
  stockMinimo: number
  precioVenta: number
  aLaVenta: boolean
  motivoApagado: MotivoApagado | null
  imagenUrl: string | null
  activo: boolean
  /** Venta bajo fórmula médica */
  requiereFormula: boolean
  /** Medicamento de control especial (FNE): fórmula con todos los datos y libro oficial */
  controlEspecial: boolean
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
  /** Datos del lote y el producto que manda el servidor (sirven aunque el lote ya no esté en memoria) */
  producto?: string | null
  productoId?: string | null
  lote?: string | null
  responsable?: string | null
  ventaNumero?: number | null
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
  /** Hecha sin internet: aún no la recibe el servidor, por eso no tiene número */
  pendiente?: boolean
  formula?: {
    tipo: 'ordinaria' | 'control_especial'
    numero: string | null
    fechaFormula: string | null
    pacienteNombre: string | null
    pacienteDocumento: string | null
    medicoNombre: string | null
    medicoRegistro: string | null
  } | null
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
  | 'vencido' | 'stock_bajo' | 'sin_stock' | 'faltante' | 'ambiente_fuera_rango'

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
  /** Rangos del termohigrómetro: °C y % de humedad relativa */
  tempAmbienteMin: number
  tempAmbienteMax: number
  humedadMin: number
  humedadMax: number
  usaNevera: boolean
  /** Droguería abierta las 24 horas: se toma la temperatura también en la noche */
  opera24h: boolean
  tempNeveraMin: number
  tempNeveraMax: number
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

export type AreaAmbiental = 'ambiente' | 'nevera'

/** Lectura del termohigrómetro o del termómetro de la nevera. */
/** Nevera o área con nombre propio y su rango (la humedad solo aplica a las áreas). */
export interface ZonaAmbiental {
  id: string
  nombre: string
  tipo: AreaAmbiental
  tempMin: number
  tempMax: number
  humedadMin: number | null
  humedadMax: number | null
  activa: boolean
  orden: number
  creadaEn: string | null
}

export interface RegistroAmbiental {
  id: string
  fecha: string
  area: AreaAmbiental
  zonaId: string | null
  zona: string | null
  /** Momento real en que se registró (en una lectura tardía difiere de `fecha`) */
  registradoEn: string
  tardio: boolean
  motivoTardio: string | null
  temperatura: number
  humedad: number | null
  fueraRango: boolean
  accionCorrectiva: string | null
  usuarioId: string
  responsable: string | null
}

export interface MovimientoLibro {
  id: string
  fecha: string
  tipo: TipoMovimiento
  lote: string
  vence: string
  entrada: number
  salida: number
  saldo: number
  documento: string | null
  motivo: string | null
  responsable: string | null
  comprobante: number | null
  formula: {
    numero: string | null
    fecha: string | null
    paciente: string | null
    documentoPaciente: string | null
    medico: string | null
    registroMedico: string | null
  } | null
}

/** Libro oficial de un medicamento de control especial en un periodo. */
export interface LibroControl {
  id: string
  nombre: string
  registroInvima: string
  laboratorio: string
  principios: string
  saldoAnterior: number
  entradas: number
  salidas: number
  saldoFinal: number
  formulas: number
  movimientos: MovimientoLibro[]
}
