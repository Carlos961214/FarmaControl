import { codigosDe } from '../api/store'
import type { Producto } from '../api/types'

export interface InfoFoto {
  subtitulo?: string
  datos: { k: string; v: string; mono?: boolean }[]
}

/** Datos que acompañan a la foto en la hoja inferior. */
export function infoFoto(p: Producto): InfoFoto {
  return {
    subtitulo: p.principios.map((x) => x.nombre).join(' · '),
    datos: [
      { k: 'Laboratorio', v: p.laboratorio },
      { k: 'EAN', v: codigosDe(p).join(' · '), mono: true },
      { k: 'Registro INVIMA', v: p.registroInvima, mono: true },
    ].filter((d) => d.v),
  }
}
