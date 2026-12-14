import type { ReactNode } from 'react'
import { useAtras } from '../utils/atras'
import { Dialog, DialogContent, DialogTitle, IconButton, Slide } from '@mui/material'

/** Ventana que sube desde abajo (en el celular, hoja inferior). Rápida: solo transform y opacidad. */
const TRANSICION = { direction: 'up' as const, easing: { enter: 'cubic-bezier(.22,1,.36,1)', exit: 'cubic-bezier(.4,0,1,1)' } }

export function Hoja({ abierta, onCerrar, titulo, subtitulo, children, ancho = 'sm' }: {
  abierta: boolean
  onCerrar: () => void
  titulo: ReactNode
  subtitulo?: ReactNode
  children: ReactNode
  ancho?: 'xs' | 'sm' | 'md'
}) {
  useAtras(abierta, onCerrar)
  return (
    <Dialog
      open={abierta}
      onClose={onCerrar}
      fullWidth
      maxWidth={ancho}
      scroll="paper"
      slots={{ transition: Slide }}
      slotProps={{ paper: { sx: { borderRadius: '18px', m: 2, width: 'calc(100% - 32px)' } }, transition: TRANSICION }}
      transitionDuration={{ enter: 160, exit: 70 }}
    >
      <DialogTitle sx={{ pr: 7, pb: 0.5 }}>
        <span className="amb-dt">{titulo}</span>
        {subtitulo && <span className="amb-ds">{subtitulo}</span>}
        <IconButton aria-label="Cerrar" onClick={onCerrar} sx={{ position: 'absolute', right: 10, top: 10 }}>
          <span aria-hidden="true" style={{ fontSize: 22, lineHeight: 1 }}>×</span>
        </IconButton>
      </DialogTitle>
      <DialogContent sx={{ pt: '14px !important' }}>{children}</DialogContent>
    </Dialog>
  )
}
