import { diasRestantes, sumarDias } from './fechas';
import type {
  ConfiguracionRow,
  DevolucionRow,
  FaltanteRow,
  IncidenteRow,
  ItemCatalogoRow,
  LoteRow,
  MovimientoRow,
  NotificacionRow,
  ProductoRow,
  UsuarioPublico,
  UsuarioRow,
  VentaRow,
} from './types';

export const num = (v: string | number | null | undefined): number =>
  v === null || v === undefined ? 0 : Number(v);

export function usuarioDto(u: UsuarioRow): UsuarioPublico {
  return {
    id: u.id,
    nombre: u.nombre,
    usuario: u.usuario,
    rol: u.rol,
    activo: u.activo,
    debeCambiarPassword: u.debe_cambiar_password,
    ultimoIngreso: u.ultimo_ingreso,
    creadoEn: u.creado_en ?? null,
    ...(u.correo !== undefined && { correo: u.correo }),
    ...(u.foto !== undefined && { foto: u.foto }),
    ...(u.ficha !== undefined && { ficha: u.ficha }),
  };
}

export function configuracionDto(c: ConfiguracionRow) {
  return {
    nombreDrogueria: c.nombre_drogueria,
    diasAvisoVencimiento: c.dias_aviso_vencimiento,
    diasCuarentena: c.dias_cuarentena,
    diasPlazoSeparacion: c.dias_plazo_separacion,
    diasEscalarAdmin: c.dias_escalar_admin,
    stockMinimoDefecto: c.stock_minimo_defecto,
    // Rangos de temperatura (°C) y humedad relativa (%) del termohigrómetro
    tempAmbienteMin: num(c.temp_ambiente_min ?? 15),
    tempAmbienteMax: num(c.temp_ambiente_max ?? 30),
    humedadMin: num(c.humedad_min ?? 35),
    humedadMax: num(c.humedad_max ?? 70),
    usaNevera: c.usa_nevera ?? true,
    // Droguería abierta las 24 horas: la temperatura se toma mañana, tarde y noche
    opera24h: c.opera_24h ?? false,
    tempNeveraMin: num(c.temp_nevera_min ?? 2),
    tempNeveraMax: num(c.temp_nevera_max ?? 8),
  };
}

export function itemCatalogoDto(i: ItemCatalogoRow) {
  return { id: i.id, nombre: i.nombre, activo: i.activo };
}

export function stockDe(
  lotes: Pick<LoteRow, 'cantidad' | 'estado' | 'retenido'>[],
) {
  const sum = (
    f: (l: Pick<LoteRow, 'cantidad' | 'estado' | 'retenido'>) => boolean,
  ) => lotes.filter(f).reduce((s, l) => s + l.cantidad, 0);
  return {
    disponibles: sum((l) => l.estado === 'disponible' && !l.retenido),
    enCuarentena: sum((l) => l.estado === 'cuarentena'),
    total: sum((l) =>
      ['disponible', 'cuarentena', 'vencido'].includes(l.estado),
    ),
  };
}

export function loteDto(
  l: LoteRow,
  config: { diasAvisoVencimiento: number; diasEscalarAdmin: number },
  productoNombre?: string,
) {
  const dias = diasRestantes(l.fecha_vencimiento);
  return {
    id: l.id,
    productoId: l.producto_id,
    producto: productoNombre ?? l.producto?.nombre_comercial ?? null,
    codigo: l.codigo,
    fechaVencimiento: l.fecha_vencimiento,
    diasRestantes: dias,
    fechaCuarentena: sumarDias(l.fecha_vencimiento, -30),
    cantidad: l.cantidad,
    estado: l.estado,
    aviso: l.estado === 'disponible' && dias <= config.diasAvisoVencimiento,
    retenido: l.retenido,
    separadoEn: l.separado_en,
    separadoPor: l.separado_por,
    cuarentenaDesde: l.cuarentena_desde,
    devolverAMasTardar: sumarDias(
      l.fecha_vencimiento,
      -config.diasEscalarAdmin,
    ),
  };
}

export function productoDto(p: ProductoRow, config: ConfiguracionRow) {
  const lotes = p.lotes ?? [];
  const s = stockDe(lotes);
  return {
    id: p.id,
    nombreComercial: p.nombre_comercial,
    formaFarmaceutica: p.forma_farmaceutica,
    formaFarmaceuticaId: p.forma_farmaceutica.id,
    formaId: p.forma_farmaceutica.id,
    presentacion: p.presentacion,
    presentacionId: p.presentacion.id,
    contenido: p.contenido,
    contenidoUnidad: p.contenido_unidad,
    presentacionTexto: `${p.presentacion.nombre} x${p.contenido}${p.contenido_unidad === 'und' ? '' : ` ${p.contenido_unidad}`}`,
    laboratorio: p.laboratorio,
    registroInvima: p.registro_invima,
    invimaVigente: p.invima_vigente,
    ean: p.ean,
    eansExtra: p.eans_extra ?? [],
    stockMinimo: p.stock_minimo,
    precioVenta: num(p.precio_venta),
    aLaVenta: p.a_la_venta,
    motivoApagado: p.motivo_apagado,
    motivoApagadoDetalle: p.motivo_apagado_detalle,
    imagenUrl: p.imagen_url,
    activo: p.activo,
    requiereFormula: p.requiere_formula ?? false,
    controlEspecial: p.control_especial ?? false,
    ubicacion: p.estante_id
      ? { estanteId: p.estante_id, nivel: p.nivel ?? 1, puesto: p.puesto ?? 1 }
      : null,
    principios: (p.principios ?? []).map((x) => ({
      principioActivoId: x.principio_activo.id,
      nombre: x.principio_activo.nombre,
      concentracion: num(x.concentracion),
      unidad: x.unidad,
    })),
    stock: s,
    lotes: lotes.map((l) =>
      loteDto(l, configuracionDto(config), p.nombre_comercial),
    ),
  };
}

export function movimientoDto(m: MovimientoRow) {
  return {
    id: m.id,
    fecha: m.fecha,
    tipo: m.tipo,
    producto: m.lote?.producto?.nombre_comercial ?? null,
    productoId: m.lote?.producto?.id ?? null,
    lote: m.lote?.codigo ?? null,
    loteId: m.lote_id,
    cantidad: m.cantidad,
    saldoLote: m.saldo_lote,
    documento: m.documento,
    motivo: m.motivo,
    responsable: m.usuario?.nombre ?? null,
    usuarioId: m.usuario_id,
    ventaId: m.venta_id,
    ventaNumero: m.venta?.numero ?? null,
  };
}

export function ventaDto(v: VentaRow) {
  return {
    id: v.id,
    numero: v.numero,
    fecha: v.fecha,
    vendedor: v.usuario?.nombre ?? null,
    usuarioId: v.usuario_id,
    medioPago: v.medio_pago,
    total: num(v.total),
    formula: v.formula
      ? {
          tipo: v.formula.tipo,
          numero: v.formula.numero,
          fechaFormula: v.formula.fecha_formula,
          pacienteNombre: v.formula.paciente_nombre,
          pacienteDocumento: v.formula.paciente_documento,
          medicoNombre: v.formula.medico_nombre,
          medicoRegistro: v.formula.medico_registro,
        }
      : null,
    detalles: (v.detalles ?? []).map((d) => ({
      id: d.id,
      productoId: d.producto_id,
      loteId: d.lote_id,
      producto: d.producto?.nombre_comercial ?? null,
      lote: d.lote?.codigo ?? null,
      fechaVencimiento: d.lote?.fecha_vencimiento ?? null,
      cantidad: d.cantidad,
      precioUnitario: num(d.precio_unitario),
      subtotal: num(d.subtotal),
    })),
  };
}

export function devolucionDto(d: DevolucionRow) {
  return {
    id: d.id,
    fecha: d.fecha,
    producto: d.lote?.producto?.nombre_comercial ?? null,
    productoId: d.lote?.producto?.id ?? null,
    lote: d.lote?.codigo ?? null,
    loteId: d.lote_id,
    cajas: d.cantidad,
    cantidad: d.cantidad,
    destino: d.destino,
    documentoSoporte: d.documento_soporte,
    responsable: d.usuario?.nombre ?? null,
    usuarioId: d.usuario_id,
  };
}

export function faltanteDto(f: FaltanteRow) {
  return {
    id: f.id,
    loteId: f.lote_id,
    reportadoPor: f.reportado_por,
    reportadoEn: f.reportado_en,
    estado: f.estado,
    resueltoPor: f.resuelto_por,
    resueltoEn: f.resuelto_en,
    producto: f.lote?.producto?.nombre_comercial ?? null,
    lote: f.lote?.codigo ?? null,
    reportador: f.reportador?.nombre ?? null,
  };
}

export function incidenteDto(i: IncidenteRow) {
  return {
    id: i.id,
    loteId: i.lote_id,
    abiertoEn: i.abierto_en,
    estado: i.estado,
    acta: i.acta,
    cerradoPor: i.cerrado_por,
    cerradoEn: i.cerrado_en,
    producto: i.lote?.producto?.nombre_comercial ?? null,
    lote: i.lote?.codigo ?? null,
  };
}

export function notificacionDto(n: NotificacionRow, usuarioId: string) {
  const leidaPor = (n.lecturas ?? []).map((l) => l.usuario_id);
  return {
    id: n.id,
    tipo: n.tipo,
    rolDestino: n.rol_destino,
    titulo: n.titulo,
    detalle: n.detalle,
    productoId: n.producto_id,
    loteId: n.lote_id,
    creadaEn: n.creada_en,
    leida: leidaPor.includes(usuarioId),
    // La persona ya la quitó de su bandeja (no se muestra, pero sigue existiendo para las demás)
    descartada: (n.lecturas ?? []).some(
      (l) => l.usuario_id === usuarioId && !!l.descartada_en,
    ),
    leidaPor,
  };
}
