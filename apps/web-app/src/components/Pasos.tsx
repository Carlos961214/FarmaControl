// Flujo por pasos, como «Registrar entrada»: barra de progreso, una pregunta por pantalla y botones Atrás / Continuar.
// Lo usan Ajustes, Temperatura y humedad, Cuarentena y el catálogo en el celular.
import type { ReactNode } from 'react'
import { Dialog, IconButton, Slide } from '@mui/material'

export function BarraPasos({ etapas, paso }: { etapas: string[]; paso: number }) {
  return (
    <div className="ent-prog" aria-label={`Paso ${paso} de ${etapas.length}: ${etapas[paso - 1]}`}>
      <div className="ent-barras">{etapas.map((e, i) => <i key={e} className={i + 1 < paso ? 'hecho' : i + 1 === paso ? 'act' : ''} />)}</div>
      <p><b>Paso {paso} de {etapas.length}</b> · {etapas[paso - 1]}</p>
    </div>
  )
}

/** Pregunta del paso, con su ayuda debajo */
export function PreguntaPaso({ titulo, ayuda }: { titulo: string; ayuda?: ReactNode }) {
  return (
    <>
      <h1>{titulo}</h1>
      {ayuda && <p className="ent-sub">{ayuda}</p>}
    </>
  )
}

/** Botones de abajo: «Atrás» (si hay) y el principal */
export function PiePasos({ atras, children, enDialogo = false }: { atras?: (() => void) | null; children: ReactNode; enDialogo?: boolean }) {
  return (
    <div className={enDialogo ? 'pasos-pie' : 'm-actbar m-actbar-2 ent-pie'}>
      {atras && <button type="button" className="b s" onClick={atras}>Atrás</button>}
      {children}
    </div>
  )
}

export function BotonSiguiente({ ok = true, onClick, texto = 'Continuar' }: { ok?: boolean; onClick: () => void; texto?: string }) {
  return <button type="button" className={`b ${ok ? 'p' : 'off'}`} disabled={!ok} onClick={onClick}>{texto}</button>
}

const SUBIR = { direction: 'up' as const }

/** El mismo flujo, en una ventana a pantalla completa (para acciones que se abren desde otra pantalla). */
export function PasosDialogo({ abierto, onCerrar, titulo, etapas, paso, children, pie, bloqueado = false }: {
  abierto: boolean
  onCerrar: () => void
  titulo: string
  etapas: string[]
  paso: number
  children: ReactNode
  pie: ReactNode
  bloqueado?: boolean
}) {
  return (
    <Dialog
      open={abierto}
      onClose={() => { if (!bloqueado) onCerrar() }}
      fullScreen
      slots={{ transition: Slide }}
      slotProps={{ transition: SUBIR }}
      transitionDuration={{ enter: 160, exit: 70 }}
      className="pasos-dlg"
    >
      <div className="pasos-top">
        <IconButton aria-label="Cerrar" onClick={onCerrar} disabled={bloqueado}><span aria-hidden="true" style={{ fontSize: 26, lineHeight: 1 }}>×</span></IconButton>
        <b>{titulo}</b>
      </div>
      <div className="pasos-cuerpo">
        <BarraPasos etapas={etapas} paso={paso} />
        <div key={paso} className="ent-vista pagina-anim">{children}</div>
      </div>
      {pie}
    </Dialog>
  )
}
