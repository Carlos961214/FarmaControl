import { useState } from 'react'
import { Box, Button, MenuItem, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from '@mui/material'
import { c } from '../theme'
import * as api from '../api/store'
import type { TipoMovimiento } from '../api/types'
import { Cantidad, Encabezado, Indicadores, Mono, Panel, Tag, Vacio, type Tono } from '../components/ui'
import { fechaHora, hoyISO, sumarDias, toISODate } from '../utils/formato'

const tonoTipo: Record<TipoMovimiento, Tono> = { entrada: 'ok', salida: 'in', ajuste: 'wa', devolucion: 'mu' }

export default function Historial() {
  const db = api.useDb()
  const [productoId, setProductoId] = useState('')
  const [usuarioId, setUsuarioId] = useState('')
  const [tipo, setTipo] = useState<TipoMovimiento | ''>('')
  const [desde, setDesde] = useState(() => sumarDias(hoyISO(), -30))
  const [hasta, setHasta] = useState(() => hoyISO())

  const lista = db.movimientos
    .filter((m) => {
      const l = api.lote(m.loteId)
      const d = toISODate(new Date(m.fecha))
      return (!productoId || l.productoId === productoId) && (!usuarioId || m.usuarioId === usuarioId) && (!tipo || m.tipo === tipo) && d >= desde && d <= hasta
    })
    .sort((a, b) => b.fecha.localeCompare(a.fecha))

  const suma = (t: TipoMovimiento) => lista.filter((m) => m.tipo === t).reduce((s, m) => s + m.cantidad, 0)
  const saldoActual = productoId ? api.stock(productoId).total : db.productos.reduce((s, p) => s + api.stock(p.id).total, 0)

  const limpiar = () => {
    setProductoId(''); setUsuarioId(''); setTipo(''); setDesde(sumarDias(hoyISO(), -30)); setHasta(hoyISO())
  }

  return (
    <>
      <Encabezado titulo="Historial" descripcion="Todos los movimientos de la farmacia. Ningún movimiento se modifica ni se borra." />
      <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
        <TextField select size="small" label="Producto" value={productoId} onChange={(e) => setProductoId(e.target.value)} sx={{ minWidth: 200 }}>
          <MenuItem value="">Todos</MenuItem>
          {db.productos.map((p) => <MenuItem key={p.id} value={p.id}>{p.nombreComercial}</MenuItem>)}
        </TextField>
        <TextField type="date" size="small" label="Desde" value={desde} onChange={(e) => setDesde(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
        <TextField type="date" size="small" label="Hasta" value={hasta} onChange={(e) => setHasta(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
        <TextField select size="small" label="Usuario" value={usuarioId} onChange={(e) => setUsuarioId(e.target.value)} sx={{ minWidth: 180 }}>
          <MenuItem value="">Todos</MenuItem>
          {db.usuarios.map((u) => <MenuItem key={u.id} value={u.id}>{u.nombre}</MenuItem>)}
        </TextField>
        <TextField select size="small" label="Tipo" value={tipo} onChange={(e) => setTipo(e.target.value as TipoMovimiento | '')} sx={{ minWidth: 150 }}>
          <MenuItem value="">Todos</MenuItem>
          {Object.entries(api.etiquetaMovimiento).map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}
        </TextField>
        <Button onClick={limpiar}>Limpiar filtros</Button>
      </Box>
      <Indicadores
        items={[
          { etiqueta: 'Entradas', valor: `+${suma('entrada')}`, tono: 'ok' },
          { etiqueta: 'Salidas', valor: `−${-suma('salida')}`, tono: 'ba' },
          { etiqueta: 'Ajustes', valor: api.textoCantidad(suma('ajuste')) },
          { etiqueta: 'Devoluciones', valor: `−${-suma('devolucion')}` },
          { etiqueta: 'Saldo actual', valor: saldoActual },
        ]}
      />
      <Panel sinPadding>
        <Box sx={{ overflowX: 'auto' }}>
          <Table>
            <TableHead>
              <TableRow><TableCell>Fecha y hora</TableCell><TableCell>Tipo</TableCell><TableCell>Producto</TableCell><TableCell>Lote</TableCell><TableCell align="right">Cajas</TableCell><TableCell align="right">Saldo lote</TableCell><TableCell>Motivo o soporte</TableCell><TableCell>Responsable</TableCell></TableRow>
            </TableHead>
            <TableBody>
              {lista.map((m) => {
                const l = api.lote(m.loteId)
                return (
                  <TableRow key={m.id}>
                    <TableCell>{fechaHora(m.fecha)}</TableCell>
                    <TableCell><Tag tono={tonoTipo[m.tipo]}>{api.etiquetaMovimiento[m.tipo]}</Tag></TableCell>
                    <TableCell>{api.producto(l.productoId).nombreComercial}</TableCell>
                    <TableCell><Mono>{l.codigo}</Mono></TableCell>
                    <TableCell align="right"><Cantidad n={m.cantidad} /></TableCell>
                    <TableCell align="right">{m.saldoLote}</TableCell>
                    <TableCell>{[m.motivo, m.documento].filter(Boolean).join(' · ')}</TableCell>
                    <TableCell>{api.usuario(m.usuarioId)?.nombre}</TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
          {lista.length === 0 && <Vacio>No hay movimientos con estos filtros.</Vacio>}
        </Box>
        <Typography sx={{ px: 2.25, py: 1.25, fontSize: 12.5, color: c.mu, borderTop: `1px solid ${c.bd2}` }}>{lista.length} movimientos</Typography>
      </Panel>
    </>
  )
}
