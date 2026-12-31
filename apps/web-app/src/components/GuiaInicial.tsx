// Guía corta de uso: aparece la primera vez que alguien entra y se puede abrir de nuevo desde el menú del usuario.
import { useState } from 'react'
import { Box, Button, Dialog, DialogActions, DialogContent, Stack, Typography } from '@mui/material'
import PointOfSaleOutlined from '@mui/icons-material/PointOfSaleOutlined'
import LocalShippingOutlined from '@mui/icons-material/LocalShippingOutlined'
import HomeOutlined from '@mui/icons-material/HomeOutlined'
import CloudOffOutlined from '@mui/icons-material/CloudOffOutlined'
import type { ReactNode } from 'react'
import { marcarVista } from './guiaEstado'

const PASOS: { icono: ReactNode; titulo: string; texto: string }[] = [
  { icono: <HomeOutlined fontSize="large" />, titulo: 'Inicio: lo que falta por hacer', texto: 'Aquí ves lo que necesita atención: lotes por separar, lecturas por completar y productos por vencer. En el celular todo está en «Tareas para hoy»; en el computador, mira «Pendiente de hoy».' },
  { icono: <PointOfSaleOutlined fontSize="large" />, titulo: 'Vender en dos pasos', texto: 'Primero agrega los productos: escanea el código con la cámara o búscalos por nombre. Luego toca «Ir a pagar», elige el medio de pago y cobra. Sale primero el lote que vence antes.' },
  { icono: <LocalShippingOutlined fontSize="large" />, titulo: 'Recibir mercancía', texto: 'En «Entrada» sigues tres pasos: el producto, el lote con su vencimiento y la cantidad, y la revisión. Puedes leer el lote con la cámara, dictarlo o escribirlo. El progreso queda fijo arriba.' },
  { icono: <CloudOffOutlined fontSize="large" />, titulo: 'Si se va el internet', texto: 'Puedes seguir vendiendo y recibiendo mercancía. Todo se guarda en el teléfono y se envía solo al volver la señal; arriba verás cuántas cosas esperan. Esta guía está siempre en el menú de tu usuario.' },
]

export default function GuiaInicial({ abierta, uid, cerrar }: { abierta: boolean; uid: string; cerrar: () => void }) {
  const [i, setI] = useState(0)
  const ultimo = i === PASOS.length - 1
  const terminar = () => { marcarVista(uid); setI(0); cerrar() }
  const p = PASOS[i]
  return (
    <Dialog open={abierta} onClose={terminar} fullWidth maxWidth="xs" aria-labelledby="guia-titulo">
      <DialogContent sx={{ pt: 4, textAlign: 'center' }}>
        <Box sx={{ width: 68, height: 68, borderRadius: '50%', bgcolor: 'var(--prs)', color: 'primary.main', display: 'grid', placeItems: 'center', mx: 'auto', mb: 2 }}>{p.icono}</Box>
        <Typography id="guia-titulo" variant="h6" sx={{ fontFamily: 'var(--serif)', fontWeight: 500, fontSize: 24, mb: 1 }}>{p.titulo}</Typography>
        <Typography variant="body1" color="text.secondary" sx={{ lineHeight: 1.6 }}>{p.texto}</Typography>
        <Stack direction="row" sx={{ justifyContent: 'center', gap: 0.75, mt: 3 }} aria-hidden="true">
          {PASOS.map((_, n) => (
            <Box key={n} sx={{ width: n === i ? 22 : 8, height: 8, borderRadius: 4, bgcolor: n === i ? 'primary.main' : 'divider', transition: 'width .2s' }} />
          ))}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5, justifyContent: 'space-between' }}>
        <Button color="inherit" onClick={terminar} sx={{ color: 'text.secondary' }}>{ultimo ? '' : 'Saltar'}</Button>
        <Stack direction="row" sx={{ gap: 1 }}>
          {i > 0 && <Button color="inherit" onClick={() => setI(i - 1)}>Atrás</Button>}
          <Button variant="contained" onClick={() => (ultimo ? terminar() : setI(i + 1))} sx={{ minWidth: 112, minHeight: 44 }}>{ultimo ? 'Empezar' : 'Siguiente'}</Button>
        </Stack>
      </DialogActions>
    </Dialog>
  )
}
