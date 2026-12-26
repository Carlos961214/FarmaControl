// Arregla las fotos que ya estaban guardadas: muestra cómo quedarían y se guardan una por una.
import { useEffect, useState } from 'react'
import * as api from '../api/store'
import { ApiError, type Producto } from '../api/types'
import { quitarFondo, tieneFondoBlanco } from '../utils/fondoBlanco'
import { Hoja } from './Hoja'
import { apilar } from './pila'

function Fila({ p, turno, listo }: { p: Producto; turno: boolean; listo: () => void }) {
  const [nueva, setNueva] = useState<string | null>(null)
  const [estado, setEstado] = useState<'espera' | 'revisar' | 'guardando' | 'guardada' | 'omitida' | 'sin'>('espera')

  useEffect(() => {
    if (!turno || estado !== 'espera') return
    let vivo = true
    quitarFondo(p.imagenUrl!)
      .then((r) => { if (!vivo) return; setNueva(r); setEstado(r ? 'revisar' : 'sin') })
      .catch(() => { if (vivo) setEstado('sin') })
      .finally(() => { if (vivo) listo() })
    return () => { vivo = false }
    // Solo arranca cuando le llega el turno
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turno])

  const guardar = async () => {
    setEstado('guardando')
    try {
      await api.editarProducto(p.id, { imagenUrl: nueva! })
      setEstado('guardada')
    } catch (e) {
      apilar((e as ApiError).message, { tono: 'mal' })
      setEstado('revisar')
    }
  }

  return (
    <li className="fsf">
      <b>{p.nombreComercial}</b>
      <div className="fsf-par">
        <img src={p.imagenUrl ?? undefined} alt="Foto actual" />
        <span aria-hidden="true">›</span>
        {nueva ? <img src={nueva} alt="Con fondo blanco" /> : <em>{estado === 'sin' ? 'No se pudo' : turno ? 'Quitando fondo…' : 'En espera'}</em>}
      </div>
      {(estado === 'revisar' || estado === 'guardando') && (
        <div className="fsf-bt">
          <button type="button" className="b s sm" disabled={estado === 'guardando'} onClick={() => setEstado('omitida')}>Dejar como está</button>
          <button type="button" className="b p sm" disabled={estado === 'guardando'} onClick={() => void guardar()}>{estado === 'guardando' ? 'Guardando…' : 'Guardar'}</button>
        </div>
      )}
      {estado === 'guardada' && <small className="pos">Guardada</small>}
      {estado === 'omitida' && <small className="mu">Se dejó como estaba</small>}
    </li>
  )
}

export default function FotosSinFondo({ productos }: { productos: Producto[] }) {
  const [pendientes, setPendientes] = useState<Producto[]>([])
  const [abiertas, setAbiertas] = useState<Producto[] | null>(null)
  const [hechas, setHechas] = useState(0)
  const clave = productos.map((p) => `${p.id}:${p.imagenUrl?.length ?? 0}`).join()

  useEffect(() => {
    let vivo = true
    void (async () => {
      const faltan: Producto[] = []
      for (const p of productos) {
        if (p.imagenUrl && !(await tieneFondoBlanco(p.imagenUrl).catch(() => true))) faltan.push(p)
      }
      if (vivo) setPendientes(faltan)
    })()
    return () => { vivo = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave])

  return (
    <>
      {pendientes.length > 0 && (
        <button type="button" className="fsf-aviso" onClick={() => { setHechas(0); setAbiertas(pendientes) }}>
          <span>{pendientes.length === 1 ? '1 foto sin fondo blanco' : `${pendientes.length} fotos sin fondo blanco`}</span>
          <b>Arreglar</b>
        </button>
      )}
      <Hoja abierta={!!abiertas} onCerrar={() => setAbiertas(null)} titulo="Fondo blanco" subtitulo="Revisa cada foto antes de guardarla.">
        <ul className="fsf-lista">
          {abiertas?.map((p, i) => <Fila key={p.id} p={p} turno={i <= hechas} listo={() => setHechas((n) => Math.max(n, i + 1))} />)}
        </ul>
      </Hoja>
    </>
  )
}
