// Datos de la app. Las pantallas leen de la caché de forma síncrona (useDb y las consultas) y los
// cambios van al core-service. Cada tema vive en su archivo; desde fuera se importa solo de aquí.
export { type Db, useDb } from './nucleo'
export { type Pendiente, usePendientes, enviarPendientes, descartarPendiente } from './cola'
export { recargar } from './sincronizacion'
export { conCache, conTTL } from './cache'
export { producto, lote, usuario, lotesDe, lotesFefo, repartoFefo, disponiblesVenta, stock, conAviso, fechaCuarentena, devolverAMasTardar, mismoEan, codigosDe, tieneEan, buscarProductos, notificacionesDe, nombreForma, textoPresentacion, MOTIVOS_APAGADO, etiquetaMovimiento, textoCantidad } from './consultas'
export { login, cambiarPassword, restaurarSesion, cerrarSesion } from './sesion'
export { type FormulaVenta, crearVenta, reportarFaltante, registrarEntrada } from './mostrador'
export { type ProductoInput, crearForma, crearPresentacion, crearProducto, analizarFotosProducto, precalentarServidor, leerLote, editarProducto } from './catalogo'
export { confirmarSeparacion, registrarDevolucion, cerrarIncidente, crearUsuario, cambiarActivo, editarUsuario, guardarConfiguracionRapido, guardarConfiguracion, marcarLeida, descartarNotificacion, descartarLeidas, marcarTodasLeidas } from './operaciones'
export { crearEstante, eliminarEstante, ubicarProducto, textoUbicacion } from './ubicaciones'
export { type PaginaHistorial, historial, type Kardex, kardex } from './historial'
export { type DatosZona, zonasAmbientales, crearZona, eliminarZona, actualizarZona, registrarAmbiental, precargarAmbiente, registrosAmbientales, libroControlEspecial } from './ambiente'
