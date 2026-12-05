// Datos de ejemplo: los mismos de infra/hasura/seeds/default/1_datos_ejemplo.sql.
// Las fechas son relativas a hoy para que los estados se vean igual cualquier día.
import type {
  Configuracion, Devolucion, ItemCatalogo, Faltante, Incidente, Lote, Movimiento, Notificacion, Producto, Usuario, Venta,
} from '../api/types'
import { hoyISO, sumarDias } from '../utils/formato'

const hoy = hoyISO()
const haceHoras = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString()
const haceDias = (d: number) => haceHoras(d * 24)

export interface DemoDb {
  usuarios: (Usuario & { password: string })[]
  formas: ItemCatalogo[]
  presentaciones: ItemCatalogo[]
  productos: Producto[]
  lotes: Lote[]
  movimientos: Movimiento[]
  ventas: Venta[]
  devoluciones: Devolucion[]
  faltantes: Faltante[]
  incidentes: Incidente[]
  notificaciones: Notificacion[]
  configuracion: Configuracion
}

// Contraseña de prueba para los usuarios de demo (solo desarrollo)
export const PASSWORD_DEMO = 'Farma2026*'

export function crearDemo(): DemoDb {
  return {
    usuarios: [
      { id: 'u1', nombre: 'Andrés Felipe Rueda', usuario: 'arueda', rol: 'administrador', activo: true, debeCambiarPassword: false, ultimoIngreso: haceHoras(3), password: PASSWORD_DEMO },
      { id: 'u2', nombre: 'Carlos Andrés Fonseca Meza', usuario: 'cfonseca', rol: 'regente', activo: true, debeCambiarPassword: false, ultimoIngreso: haceHoras(2), password: PASSWORD_DEMO },
      { id: 'u3', nombre: 'Andrés Felipe Pineda', usuario: 'apineda', rol: 'auxiliar', activo: true, debeCambiarPassword: false, ultimoIngreso: haceHoras(2), password: PASSWORD_DEMO },
      { id: 'u4', nombre: 'Auxiliar de apoyo', usuario: 'auxiliar2', rol: 'auxiliar', activo: false, debeCambiarPassword: false, ultimoIngreso: haceDias(18), password: PASSWORD_DEMO },
    ],
    formas: [
      { id: 'f1', nombre: 'Tableta', activo: true },
      { id: 'f2', nombre: 'Cápsula', activo: true },
      { id: 'f3', nombre: 'Jarabe', activo: true },
      { id: 'f4', nombre: 'Suspensión', activo: true },
      { id: 'f5', nombre: 'Crema', activo: true },
      { id: 'f6', nombre: 'Solución inyectable', activo: true },
    ],
    presentaciones: [
      { id: 'e1', nombre: 'Caja', activo: true },
      { id: 'e2', nombre: 'Blíster', activo: true },
      { id: 'e3', nombre: 'Frasco', activo: true },
      { id: 'e4', nombre: 'Sobre', activo: true },
      { id: 'e5', nombre: 'Tubo', activo: true },
      { id: 'e6', nombre: 'Ampolla', activo: true },
    ],
    productos: [
      { id: 'p1', nombreComercial: 'Analgesil 500', formaId: 'f1', presentacionId: 'e1', contenido: 10, contenidoUnidad: 'und', laboratorio: 'Laboratorio Andino', registroInvima: '2019M-0012345', invimaVigente: true, ean: '07701234567897', stockMinimo: 10, precioVenta: 6500, aLaVenta: true, motivoApagado: null, imagenUrl: null, activo: true, requiereFormula: false, controlEspecial: false, principios: [{ nombre: 'acetaminofén', concentracion: 500, unidad: 'mg' }] },
      { id: 'p2', nombreComercial: 'Presiocard Plus', formaId: 'f1', presentacionId: 'e1', contenido: 30, contenidoUnidad: 'und', laboratorio: 'Cardiofarma', registroInvima: '2020M-0045678', invimaVigente: true, ean: '07702345678908', stockMinimo: 5, precioVenta: 38900, aLaVenta: false, motivoApagado: 'retiro_laboratorio', imagenUrl: null, activo: true, requiereFormula: false, controlEspecial: false, principios: [{ nombre: 'losartán', concentracion: 50, unidad: 'mg' }, { nombre: 'hidroclorotiazida', concentracion: 12.5, unidad: 'mg' }] },
      { id: 'p3', nombreComercial: 'Ibufen 400', formaId: 'f1', presentacionId: 'e1', contenido: 10, contenidoUnidad: 'und', laboratorio: 'Laboratorio Andino', registroInvima: '2018M-0098765', invimaVigente: true, ean: '07703456789019', stockMinimo: 10, precioVenta: 7800, aLaVenta: true, motivoApagado: null, imagenUrl: null, activo: true, requiereFormula: false, controlEspecial: false, principios: [{ nombre: 'ibuprofeno', concentracion: 400, unidad: 'mg' }] },
      { id: 'p4', nombreComercial: 'Amoxidal 500', formaId: 'f2', presentacionId: 'e1', contenido: 12, contenidoUnidad: 'und', laboratorio: 'Genéricos del Valle', registroInvima: '2017M-0076543', invimaVigente: true, ean: '07704567890120', stockMinimo: 10, precioVenta: 14200, aLaVenta: true, motivoApagado: null, imagenUrl: null, activo: true, requiereFormula: false, controlEspecial: false, principios: [{ nombre: 'amoxicilina', concentracion: 500, unidad: 'mg' }] },
      { id: 'p5', nombreComercial: 'Gastrol 20', formaId: 'f2', presentacionId: 'e1', contenido: 14, contenidoUnidad: 'und', laboratorio: 'Genéricos del Valle', registroInvima: '2021M-0034567', invimaVigente: true, ean: '07705678901231', stockMinimo: 5, precioVenta: 12500, aLaVenta: true, motivoApagado: null, imagenUrl: null, activo: true, requiereFormula: false, controlEspecial: false, principios: [{ nombre: 'omeprazol', concentracion: 20, unidad: 'mg' }] },
      { id: 'p6', nombreComercial: 'Loratin 10', formaId: 'f1', presentacionId: 'e1', contenido: 10, contenidoUnidad: 'und', laboratorio: 'Alergia Pharma', registroInvima: '2016M-0023456', invimaVigente: false, ean: '07706789012342', stockMinimo: 5, precioVenta: 9300, aLaVenta: true, motivoApagado: null, imagenUrl: null, activo: true, requiereFormula: false, controlEspecial: false, principios: [{ nombre: 'loratadina', concentracion: 10, unidad: 'mg' }] },
    ],
    lotes: [
      { id: 'l1', productoId: 'p1', codigo: 'L2301', fechaVencimiento: sumarDias(hoy, 167), cantidad: 10, estado: 'disponible', cuarentenaDesde: null, separadoEn: null, separadoPor: null, retenido: false },
      { id: 'l2', productoId: 'p1', codigo: 'L2405', fechaVencimiento: sumarDias(hoy, 350), cantidad: 20, estado: 'disponible', cuarentenaDesde: null, separadoEn: null, separadoPor: null, retenido: false },
      { id: 'l3', productoId: 'p2', codigo: 'P550', fechaVencimiento: sumarDias(hoy, 309), cantidad: 15, estado: 'disponible', cuarentenaDesde: null, separadoEn: null, separadoPor: null, retenido: false },
      { id: 'l4', productoId: 'p3', codigo: 'I330', fechaVencimiento: sumarDias(hoy, 87), cantidad: 12, estado: 'disponible', cuarentenaDesde: null, separadoEn: null, separadoPor: null, retenido: false },
      { id: 'l5', productoId: 'p3', codigo: 'I402', fechaVencimiento: sumarDias(hoy, 258), cantidad: 18, estado: 'disponible', cuarentenaDesde: null, separadoEn: null, separadoPor: null, retenido: false },
      { id: 'l6', productoId: 'p4', codigo: 'A118', fechaVencimiento: sumarDias(hoy, 51), cantidad: 8, estado: 'disponible', cuarentenaDesde: null, separadoEn: null, separadoPor: null, retenido: false },
      { id: 'l7', productoId: 'p5', codigo: 'G077', fechaVencimiento: sumarDias(hoy, 26), cantidad: 6, estado: 'cuarentena', cuarentenaDesde: sumarDias(hoy, -4), separadoEn: null, separadoPor: null, retenido: false },
      { id: 'l8', productoId: 'p6', codigo: 'LR09', fechaVencimiento: sumarDias(hoy, -3), cantidad: 2, estado: 'vencido', cuarentenaDesde: sumarDias(hoy, -33), separadoEn: haceDias(33), separadoPor: 'u3', retenido: false },
    ],
    movimientos: [
      { id: 'm1', fecha: haceDias(16), tipo: 'entrada', loteId: 'l1', cantidad: 13, saldoLote: 13, documento: 'Factura FV-8761', motivo: 'Recepción', usuarioId: 'u3' },
      { id: 'm2', fecha: haceDias(13), tipo: 'entrada', loteId: 'l2', cantidad: 20, saldoLote: 20, documento: 'Factura FV-8790', motivo: 'Recepción', usuarioId: 'u3' },
      { id: 'm3', fecha: haceDias(6), tipo: 'ajuste', loteId: 'l1', cantidad: -1, saldoLote: 12, documento: 'Foto y acta AC-014', motivo: 'Caja dañada en estante', usuarioId: 'u2' },
      { id: 'm4', fecha: haceDias(40), tipo: 'entrada', loteId: 'l3', cantidad: 15, saldoLote: 15, documento: 'Factura FV-8601', motivo: 'Recepción', usuarioId: 'u3' },
      { id: 'm5', fecha: haceDias(50), tipo: 'entrada', loteId: 'l4', cantidad: 12, saldoLote: 12, documento: 'Factura FV-8540', motivo: 'Recepción', usuarioId: 'u3' },
      { id: 'm6', fecha: haceHoras(3), tipo: 'entrada', loteId: 'l5', cantidad: 18, saldoLote: 18, documento: 'Factura FV-8812', motivo: 'Recepción', usuarioId: 'u3' },
      { id: 'm7', fecha: haceDias(60), tipo: 'entrada', loteId: 'l6', cantidad: 8, saldoLote: 8, documento: 'Factura FV-8455', motivo: 'Recepción', usuarioId: 'u3' },
      { id: 'm8', fecha: haceDias(70), tipo: 'entrada', loteId: 'l7', cantidad: 6, saldoLote: 6, documento: 'Factura FV-8390', motivo: 'Recepción', usuarioId: 'u3' },
      { id: 'm9', fecha: haceDias(90), tipo: 'entrada', loteId: 'l8', cantidad: 2, saldoLote: 2, documento: 'Factura FV-8211', motivo: 'Recepción', usuarioId: 'u3' },
      { id: 'm10', fecha: haceHoras(1), tipo: 'salida', loteId: 'l1', cantidad: -2, saldoLote: 10, documento: 'Comprobante 1', motivo: 'Dispensación', usuarioId: 'u3', ventaId: 'v1' },
    ],
    ventas: [
      { id: 'v1', numero: 1, fecha: haceHoras(1), usuarioId: 'u3', medioPago: 'efectivo', total: 13000, detalles: [{ productoId: 'p1', loteId: 'l1', cantidad: 2, precioUnitario: 6500, subtotal: 13000 }] },
    ],
    devoluciones: [
      { id: 'd1', fecha: haceDias(20), loteId: 'lx1', destino: 'proveedor', documentoSoporte: 'Nota 0431', cantidad: 4, usuarioId: 'u2' },
      { id: 'd2', fecha: haceDias(34), loteId: 'lx2', destino: 'bodega', documentoSoporte: 'Remisión B-112', cantidad: 9, usuarioId: 'u2' },
    ],
    faltantes: [],
    incidentes: [{ id: 'i1', loteId: 'l8', abiertoEn: haceDias(3), estado: 'abierto', acta: null }],
    notificaciones: [
      { id: 'n1', tipo: 'sin_separar', rolDestino: 'auxiliar', titulo: 'Gastrol 20 · G077 sigue sin separar', detalle: 'Pásalo al área de cuarentena. Lleva 3 días de retraso.', creadaEn: haceHoras(4), leidaPor: [] },
      { id: 'n2', tipo: 'sin_stock', rolDestino: 'auxiliar', titulo: 'Gastrol 20 sin cajas disponibles', detalle: 'Las 6 cajas están en cuarentena. Avísale al regente si hay que pedir.', creadaEn: haceHoras(4), leidaPor: [] },
      { id: 'n3', tipo: 'stock_bajo', rolDestino: 'auxiliar', titulo: 'Por agotarse: Amoxidal 500', detalle: '8 cajas disponibles; el mínimo es 10.', creadaEn: haceHoras(4), leidaPor: [] },
      { id: 'n4', tipo: 'vence_pronto', rolDestino: 'auxiliar', titulo: '2 lotes vencen en 90 días o menos', detalle: 'Amoxidal A118 en 51 días · Ibufen I330 en 87 días.', creadaEn: haceHoras(4), leidaPor: [] },
      { id: 'n5', tipo: 'vencido', rolDestino: 'regente', titulo: 'Incidente: Loratin 10 · LR09 vencido', detalle: 'Quedan 2 cajas. Ciérralo con la devolución y el acta.', creadaEn: haceDias(3), leidaPor: [] },
      { id: 'n6', tipo: 'sin_separar', rolDestino: 'regente', titulo: 'Gastrol 20 · G077 sin separar', detalle: `3 días de retraso. Debe devolverse a más tardar el ${sumarDias(hoy, 11).split('-').reverse().join('/')}.`, creadaEn: haceHoras(4), leidaPor: [] },
      { id: 'n7', tipo: 'stock_bajo', rolDestino: 'regente', titulo: 'Stock bajo en 2 productos', detalle: 'Gastrol 20 sin cajas disponibles · Amoxidal 500 con 8 de 10.', creadaEn: haceHoras(4), leidaPor: [] },
      { id: 'n8', tipo: 'vencido', rolDestino: 'administrador', titulo: 'Escalado: Loratin 10 · LR09 vencido', detalle: 'El lote se venció en la farmacia. Falta cerrar el incidente.', creadaEn: haceDias(3), leidaPor: [] },
      { id: 'n9', tipo: 'sin_separar', rolDestino: 'administrador', titulo: 'Escalado: Gastrol 20 · G077 sin separar', detalle: 'El regente ya fue avisado. Revisa el plazo de devolución.', creadaEn: haceHoras(4), leidaPor: [] },
      { id: 'n10', tipo: 'stock_bajo', rolDestino: 'administrador', titulo: 'Stock bajo en 2 productos', detalle: 'Gastrol 20 sin cajas disponibles · Amoxidal 500 con 8 de 10.', creadaEn: haceHoras(4), leidaPor: [] },
    ],
    configuracion: {
      nombreDrogueria: 'Droguería San Rafael',
      diasAvisoVencimiento: 90,
      diasCuarentena: 30,
      diasPlazoSeparacion: 1,
      diasEscalarAdmin: 15,
      stockMinimoDefecto: 10,
      tempAmbienteMin: 15,
      tempAmbienteMax: 30,
      humedadMin: 35,
      humedadMax: 70,
      usaNevera: true,
      opera24h: false,
      tempNeveraMin: 2,
      tempNeveraMax: 8,
    },
  }
}

// Lotes ya devueltos (solo para mostrar el historial de devoluciones)
export const lotesHistoricos: Record<string, { producto: string; codigo: string }> = {
  lx1: { producto: 'Amoxidal 500', codigo: 'A097' },
  lx2: { producto: 'Ibufen 400', codigo: 'I288' },
}
