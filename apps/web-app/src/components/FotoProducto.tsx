// Miniatura de la foto de un producto: al tocarla se abre en la ventana flotante (VistaFoto).
import { useState } from 'react'
import VistaFoto from './VistaFoto'
import { origenDe, type Origen } from './origenFoto'
import type { InfoFoto } from './fotoInfo'

export default function FotoProducto({ src, nombre, size = 40, info }: { src: string; nombre: string; size?: number; info?: InfoFoto }) {
  const [origen, setOrigen] = useState<Origen | null>(null)
  const detalle = [info?.subtitulo, info?.datos.find((d) => d.k === 'Laboratorio')?.v].filter(Boolean).join(' · ')
  return (
    <>
      <button
        type="button"
        className="foto-mini"
        aria-label={`Ampliar imagen de ${nombre}`}
        onClick={(e) => {
          e.stopPropagation() // en Inventario la fila abre el kardex: la foto no debe dispararlo
          setOrigen(origenDe(e.currentTarget))
        }}
        style={{ width: size, height: size }}
      >
        <img className="pimg" src={src} alt="" loading="lazy" decoding="async" width={size} height={size} style={{ width: size, height: size }} />
      </button>
      {origen && <VistaFoto src={src} nombre={nombre} detalle={detalle} desde={origen} alCerrar={() => setOrigen(null)} />}
    </>
  )
}
