// Temperatura, humedad y libro de control especial.
import { http } from '../client'
import { type ZonaAmbiental, type LibroControl, type RegistroAmbiental } from '../types'
import { hoyISO, sumarDias } from '../../utils/formato'
import { conCache, invalidarAmbiente } from './cache'
import { recargar } from './sincronizacion'

export type DatosZona = {
  nombre: string
  tipo: 'ambiente' | 'nevera'
  tempMin: number
  tempMax: number
  humedadMin?: number | null
  humedadMax?: number | null
}

export async function zonasAmbientales(todas = false) {
  return (await http.get<{ zonas: ZonaAmbiental[] }>(`/ambiente/zonas${todas ? '?todas=1' : ''}`)).zonas
}

export function crearZona(d: DatosZona) {
  return http.post<ZonaAmbiental>('/ambiente/zonas', d).finally(invalidarAmbiente)
}

export function eliminarZona(id: string) {
  return http.delete<{ ok: true }>(`/ambiente/zonas/${id}`).finally(invalidarAmbiente)
}

export function actualizarZona(id: string, d: Partial<Omit<DatosZona, 'tipo'>> & { activa?: boolean }) {
  return http.patch<ZonaAmbiental>(`/ambiente/zonas/${id}`, d).finally(invalidarAmbiente)
}

export async function registrarAmbiental(d: {
  fecha?: string
  jornada?: 'manana' | 'tarde' | 'noche'
  motivoTardio?: string
  zonaId: string
  temperatura: number
  humedad?: number | null
  accionCorrectiva?: string
}): Promise<RegistroAmbiental> {
  const r = await http.post<RegistroAmbiental>('/ambiente', d).finally(invalidarAmbiente)
  // El aviso de fuera de rango llega como notificación
  if (r.fueraRango) void recargar().catch(() => {})
  return r
}

/** Deja en memoria lo que muestra Temperatura, para que abra ya con datos. */
export function precargarAmbiente(): Promise<unknown> {
  const hoy = hoyISO()
  const desde = sumarDias(hoy, -30)
  return Promise.all([
    conCache('zonas:todas', () => zonasAmbientales(true), () => {}),
    conCache(`amb:${desde}:${hoy}`, () => registrosAmbientales(desde, hoy), () => {}),
  ])
}

export function registrosAmbientales(desde: string, hasta: string) {
  return http.get<{ desde: string; hasta: string; registros: RegistroAmbiental[] }>(
    `/ambiente?desde=${encodeURIComponent(desde)}&hasta=${encodeURIComponent(hasta)}`,
  )
}

export function libroControlEspecial(desde: string, hasta: string, productoId?: string) {
  const q = new URLSearchParams({ desde, hasta })
  if (productoId) q.set('productoId', productoId)
  return http.get<{ desde: string; hasta: string; productos: LibroControl[] }>(`/control-especial/libro?${q}`)
}
