import type { Ficha } from './ficha';
export type Rol = 'auxiliar' | 'regente' | 'administrador';
export type MedioPago = 'efectivo' | 'tarjeta' | 'transferencia';
export type TipoMovimiento = 'entrada' | 'salida' | 'ajuste' | 'devolucion';
export type EstadoLote =
  'disponible' | 'cuarentena' | 'vencido' | 'devuelto' | 'agotado';
export type MotivoApagado =
  'retiro_laboratorio' | 'alerta_sanitaria' | 'revision_calidad' | 'otro';
export type MotivoAjuste =
  'faltante_conteo' | 'caja_danada' | 'error_registro' | 'sobrante_conteo';

export interface UsuarioRow {
  id: string;
  nombre: string;
  usuario: string;
  password_hash?: string;
  rol: Rol;
  activo: boolean;
  debe_cambiar_password: boolean;
  ultimo_ingreso: string | null;
  creado_en?: string | null;
  /** Solo se pide en las consultas del administrador: no viaja en la sincronización. */
  correo?: string | null;
  foto?: string | null;
  ficha?: Ficha | null;
}

export interface UsuarioPublico {
  id: string;
  nombre: string;
  usuario: string;
  rol: Rol;
  activo: boolean;
  debeCambiarPassword: boolean;
  ultimoIngreso: string | null;
  creadoEn: string | null;
  correo?: string | null;
  foto?: string | null;
  ficha?: Ficha | null;
}

export interface ConfiguracionRow {
  id: number;
  nombre_drogueria: string;
  dias_aviso_vencimiento: number;
  dias_cuarentena: number;
  dias_plazo_separacion: number;
  dias_escalar_admin: number;
  stock_minimo_defecto: number;
  temp_ambiente_min: string | number;
  temp_ambiente_max: string | number;
  humedad_min: string | number;
  humedad_max: string | number;
  usa_nevera: boolean;
  opera_24h: boolean;
  temp_nevera_min: string | number;
  temp_nevera_max: string | number;
}

export interface PrincipioRow {
  concentracion: string | number;
  unidad: string;
  principio_activo: { id: string; nombre: string };
}

export interface LoteRow {
  id: string;
  producto_id: string;
  codigo: string;
  fecha_vencimiento: string;
  cantidad: number;
  estado: EstadoLote;
  cuarentena_desde: string | null;
  separado_en: string | null;
  separado_por: string | null;
  retenido: boolean;
  separador?: { id: string; nombre: string } | null;
  producto?: {
    id: string;
    nombre_comercial: string;
    stock_minimo?: number;
  } | null;
}

export interface EstanteRow {
  id: string;
  nombre: string;
  niveles: number;
  puestos: number;
}

export interface ProductoRow {
  id: string;
  nombre_comercial: string;
  contenido: number;
  contenido_unidad: 'und' | 'ml' | 'g';
  laboratorio: string;
  registro_invima: string;
  invima_vigente: boolean;
  ean: string;
  eans_extra?: string[] | null;
  stock_minimo: number;
  precio_venta: string | number;
  a_la_venta: boolean;
  motivo_apagado: MotivoApagado | null;
  motivo_apagado_detalle: string | null;
  imagen_url: string | null;
  activo: boolean;
  requiere_formula: boolean;
  control_especial: boolean;
  estante_id?: string | null;
  nivel?: number | null;
  puesto?: number | null;
  forma_farmaceutica: { id: string; nombre: string; activo: boolean };
  presentacion: { id: string; nombre: string; activo: boolean };
  principios: PrincipioRow[];
  lotes?: LoteRow[];
}

export interface MovimientoRow {
  id: string;
  fecha: string;
  tipo: TipoMovimiento;
  lote_id: string;
  cantidad: number;
  saldo_lote: number;
  documento: string | null;
  motivo: string | null;
  usuario_id: string;
  venta_id: string | null;
  devolucion_id: string | null;
  lote?: {
    codigo: string;
    producto?: { id: string; nombre_comercial: string } | null;
  } | null;
  usuario?: { id: string; nombre: string } | null;
  venta?: { numero: number } | null;
}

export interface VentaDetalleRow {
  id: string;
  producto_id: string;
  lote_id: string;
  cantidad: number;
  precio_unitario: string | number;
  subtotal: string | number;
  producto?: { nombre_comercial: string } | null;
  lote?: { codigo: string; fecha_vencimiento: string } | null;
}

export interface VentaRow {
  id: string;
  numero: number;
  fecha: string;
  usuario_id: string;
  medio_pago: MedioPago;
  total: string | number;
  usuario?: { id: string; nombre: string } | null;
  formula?: {
    tipo: 'ordinaria' | 'control_especial';
    numero: string | null;
    fecha_formula: string | null;
    paciente_nombre: string | null;
    paciente_documento: string | null;
    medico_nombre: string | null;
    medico_registro: string | null;
  } | null;
  detalles: VentaDetalleRow[];
}

export interface DevolucionRow {
  id: string;
  fecha: string;
  lote_id: string;
  destino: 'proveedor' | 'bodega';
  documento_soporte: string;
  cantidad: number;
  usuario_id: string;
  lote?: {
    codigo: string;
    producto?: { id: string; nombre_comercial: string } | null;
  } | null;
  usuario?: { id: string; nombre: string } | null;
}

export interface FaltanteRow {
  id: string;
  lote_id: string;
  reportado_por: string;
  reportado_en: string;
  estado: 'abierto' | 'resuelto';
  resuelto_por: string | null;
  resuelto_en: string | null;
  lote?: {
    codigo: string;
    producto?: { id: string; nombre_comercial: string } | null;
  } | null;
  reportador?: { id: string; nombre: string } | null;
}

export interface IncidenteRow {
  id: string;
  lote_id: string;
  abierto_en: string;
  estado: 'abierto' | 'cerrado';
  acta: string | null;
  cerrado_por: string | null;
  cerrado_en: string | null;
  lote?: {
    codigo: string;
    cantidad: number;
    producto?: { id: string; nombre_comercial: string } | null;
  } | null;
}

export interface NotificacionRow {
  id: string;
  tipo: string;
  rol_destino: Rol;
  titulo: string;
  detalle: string;
  producto_id: string | null;
  lote_id: string | null;
  creada_en: string;
  resuelta: boolean;
  lecturas?: { usuario_id: string; descartada_en?: string | null }[];
}

export interface ItemCatalogoRow {
  id: string;
  nombre: string;
  activo: boolean;
}
