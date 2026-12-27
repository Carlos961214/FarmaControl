// Productos, catálogos y lectura de cajas con la cámara.
import { http } from '../client'
import { type ItemCatalogo, type LecturaLote, type Producto, type DatosProductoAnalizado } from '../types'
import { INTERRUPTORES, ponerEnProducto, porGuardar, recargaEnCurso, recargar } from './sincronizacion'
import { cambio, estado } from './nucleo'

export type ProductoInput = Omit<Producto, 'id' | 'activo'>

const aApi = (d: Partial<ProductoInput>) => {
  const { formaId, ...resto } = d
  return {
    ...resto,
    ...(formaId !== undefined ? { formaFarmaceuticaId: formaId } : {}),
    ...(resto.principios
      ? { principios: resto.principios.map((p) => ({ nombre: p.nombre, concentracion: p.concentracion, unidad: p.unidad })) }
      : {}),
  }
}

export async function crearForma(nombre: string): Promise<ItemCatalogo> {
  const item = await http.post<ItemCatalogo>('/formas-farmaceuticas', { nombre })
  await recargar()
  return item
}

export async function crearPresentacion(nombre: string): Promise<ItemCatalogo> {
  const item = await http.post<ItemCatalogo>('/presentaciones', { nombre })
  await recargar()
  return item
}

export async function crearProducto(d: ProductoInput): Promise<Producto> {
  const p = await http.post<Producto>('/productos', aApi(d))
  await recargar()
  return p
}

export async function analizarFotosProducto(
  fotos: File[],
  codigoBarras?: string,
): Promise<DatosProductoAnalizado> {
  const datos = new FormData()
  fotos.forEach((foto) => datos.append('fotos', foto))
  if (codigoBarras) datos.append('codigoBarras', codigoBarras)
  return http.postForm<DatosProductoAnalizado>('/productos/analizar-fotos', datos)
}

/** Despierta el servidor y la conexión antes de la primera lectura con cámara (arranque en frío). */
export function precalentarServidor(): void {
  void http.get('/auth/me').catch(() => {})
}

/** Lee lote y vencimiento de una foto recortada de la caja. */
export async function leerLote(foto: Blob): Promise<LecturaLote> {
  const datos = new FormData()
  datos.append('foto', foto, 'lote.jpg')
  return http.postForm<LecturaLote>('/entradas/leer-lote', datos)
}

export async function editarProducto(pid: string, cambios: Partial<Producto>): Promise<Producto> {
  const enviar = () => http.patch<Producto>(`/productos/${pid}`, aApi(cambios as Partial<ProductoInput>))
  const antes = estado.db.productos.find((p) => p.id === pid)
  const claves = Object.keys(cambios) as (keyof Producto)[]
  if (!antes || !claves.every((k) => INTERRUPTORES.includes(k))) {
    const p = await enviar()
    await recargar()
    return p
  }

  // Los interruptores se mueven al tocarlos y se guardan por detrás, en el orden en que se tocaron
  const previo = porGuardar.get(pid)
  const guardado = (previo?.turno ?? Promise.resolve()).catch(() => {}).then(enviar)
  const envio = { cambios: { ...previo?.cambios, ...cambios }, turno: guardado as Promise<unknown> }
  porGuardar.set(pid, envio)
  ponerEnProducto(pid, cambios)
  cambio()
  const soltar = () => { if (porGuardar.get(pid) === envio) porGuardar.delete(pid) }
  let p: Producto
  try {
    p = await guardado
  } catch (e) {
    if (porGuardar.get(pid) === envio) {
      porGuardar.delete(pid)
      ponerEnProducto(pid, Object.fromEntries(claves.map((k) => [k, antes[k]])) as Partial<Producto>)
      cambio()
    }
    throw e
  }
  // Se espera la descarga que ya iba en camino y se pide una nueva, que sí trae el cambio
  await (recargaEnCurso ?? Promise.resolve()).catch(() => {})
  await recargar().catch(() => {})
  soltar()
  return p
}
