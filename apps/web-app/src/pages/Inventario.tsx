import { Fragment, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Box, Button, Chip, Dialog, DialogContent, DialogTitle, IconButton, InputAdornment, Tab, Table, TableBody, TableCell, TableHead,
  TableRow, Tabs, TextField, Typography,
} from '@mui/material'
import CloseRounded from '@mui/icons-material/CloseRounded'
import SearchOutlined from '@mui/icons-material/SearchOutlined'
import PrintOutlined from '@mui/icons-material/PrintOutlined'
import FileDownloadOutlined from '@mui/icons-material/FileDownloadOutlined'
import { c } from '../theme'
import * as api from '../api/store'
import type { Lote, Producto } from '../api/types'
import { Encabezado, EstadoLoteTag, Mono, Panel, Tag, Vacio, Vence } from '../components/ui'
import { fecha, fechaHora, hoyISO, sumarDias, toISODate } from '../utils/formato'

type Filtro = 'todos' | 'con_aviso' | 'en_cuarentena'

export default function Inventario() {
  const db = api.useDb()
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const filtro = (params.get('filtro') as Filtro) ?? 'todos'
  const [kardex, setKardex] = useState<Producto | null>(null)

  const setParam = (k: string, v: string) => {
    const n = new URLSearchParams(params)
    if (v) n.set(k, v)
    else n.delete(k)
    setParams(n, { replace: true })
  }

  const lotesVisibles = (p: Producto) => api.lotesFefo(p.id, true).filter((l) => l.cantidad > 0 || l.estado === 'vencido')
  const tieneAviso = (p: Producto) => lotesVisibles(p).some((l) => api.conAviso(l))
  const tieneCuarentena = (p: Producto) => lotesVisibles(p).some((l) => l.estado === 'cuarentena' || l.estado === 'vencido')

  const base = api.buscarProductos(q).filter((p) => p.activo)
  const productos = base.filter((p) => (filtro === 'con_aviso' ? tieneAviso(p) : filtro === 'en_cuarentena' ? tieneCuarentena(p) : true))
  const totalCajas = base.reduce((s, p) => s + api.stock(p.id).total, 0)

  return (
    <>
      <Encabezado
        titulo="Inventario"
        descripcion={`${totalCajas} cajas en ${base.length} productos. Los lotes aparecen en el orden en que deben salir (FEFO).`}
      />
      <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center', fontSize: 12.5, color: c.mu }}>
        <Leyenda color="#3BA57A" texto={`Disponible más de ${db.configuracion.diasAvisoVencimiento} días`} />
        <Leyenda color="#E2A336" texto={`Aviso ${db.configuracion.diasAvisoVencimiento} o menos`} />
        <Leyenda color="#E5484D" texto={`Cuarentena ${db.configuracion.diasCuarentena} o menos`} />
      </Box>
      <Panel sinPadding>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, px: 1, borderBottom: `1px solid ${c.bd2}`, flexWrap: 'wrap' }}>
          <Tabs value={filtro} onChange={(_, v) => setParam('filtro', v === 'todos' ? '' : v)} sx={{ minHeight: 44, '& .MuiTab-root': { minHeight: 44, fontSize: 13.5 } }}>
            <Tab value="todos" label={`Todos ${base.length}`} />
            <Tab value="con_aviso" label={`Con aviso ${base.filter(tieneAviso).length}`} />
            <Tab value="en_cuarentena" label={`En cuarentena ${base.filter(tieneCuarentena).length}`} />
          </Tabs>
          <Box sx={{ flex: 1 }} />
          <TextField
            size="small" placeholder="Filtrar por producto, principio o lote" value={q} onChange={(e) => setParam('q', e.target.value)}
            slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchOutlined sx={{ fontSize: 18 }} /></InputAdornment> } }}
            sx={{ width: { xs: '100%', sm: 300 }, my: 1, mr: 1 }}
          />
        </Box>
        <Box sx={{ overflowX: 'auto' }}>
          <Table>
            <TableHead>
              <TableRow><TableCell>Producto · lote</TableCell><TableCell>Vence</TableCell><TableCell>Tiempo restante</TableCell><TableCell align="right">Cajas</TableCell><TableCell>Estado</TableCell></TableRow>
            </TableHead>
            <TableBody>
              {productos.map((p) => {
                const s = api.stock(p.id)
                const lotes = lotesVisibles(p)
                const notas: { t: string; tono: 'ba' | 'wa' }[] = []
                if (!p.aLaVenta) notas.push({ t: 'Apagado · no vender', tono: 'ba' })
                if (!p.invimaVigente) notas.push({ t: 'INVIMA no vigente', tono: 'ba' })
                if (s.disponibles === 0) notas.push({ t: '0 disponibles', tono: 'ba' })
                else if (s.disponibles < p.stockMinimo) notas.push({ t: `Stock bajo · mín. ${p.stockMinimo}`, tono: 'wa' })
                return (
                  <Fragment key={p.id}>
                    <TableRow sx={{ '& td': { bgcolor: '#FBFCFB' } }}>
                      <TableCell colSpan={3}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, flexWrap: 'wrap' }}>
                          <Typography sx={{ fontWeight: 600 }}>{p.nombreComercial}</Typography>
                          <Typography sx={{ fontSize: 12.5, color: c.mu }}>{p.principios.map((x) => `${x.nombre} ${String(x.concentracion).replace('.', ',')} ${x.unidad}`).join(' · ')}</Typography>
                          {notas.map((n) => <Tag key={n.t} tono={n.tono}>{n.t}</Tag>)}
                        </Box>
                      </TableCell>
                      <TableCell align="right"><b>{s.total}</b></TableCell>
                      <TableCell><Button size="small" variant="outlined" onClick={() => setKardex(p)}>Kardex</Button></TableCell>
                    </TableRow>
                    {lotes.map((l) => (
                      <TableRow key={l.id}>
                        <TableCell sx={{ pl: 5 }}><Mono>{l.codigo}</Mono></TableCell>
                        <TableCell>{fecha(l.fechaVencimiento)}</TableCell>
                        <TableCell><Vence lote={l} /></TableCell>
                        <TableCell align="right">{l.cantidad}</TableCell>
                        <TableCell><EstadoLoteTag lote={l} /></TableCell>
                      </TableRow>
                    ))}
                    {lotes.length === 0 && <TableRow><TableCell colSpan={5} sx={{ pl: 5, color: c.mu }}>Sin lotes con existencias.</TableCell></TableRow>}
                  </Fragment>
                )
              })}
            </TableBody>
          </Table>
          {productos.length === 0 && <Vacio>No hay productos con ese filtro.</Vacio>}
        </Box>
      </Panel>
      {kardex && <KardexDialog key={kardex.id} producto={kardex} cerrar={() => setKardex(null)} />}
    </>
  )
}

function Leyenda({ color, texto }: { color: string; texto: string }) {
  return <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}><Box sx={{ width: 10, height: 10, borderRadius: '3px', bgcolor: color }} />{texto}</Box>
}

function KardexDialog({ producto, cerrar }: { producto: Producto | null; cerrar: () => void }) {
  const db = api.useDb()
  const [desde, setDesde] = useState(() => sumarDias(hoyISO(), -45))
  const [hasta, setHasta] = useState(() => hoyISO())
  const [loteId, setLoteId] = useState<string | null>(null)
  if (!producto) return null

  const lotes: Lote[] = db.lotes.filter((l) => l.productoId === producto.id).sort((a, b) => a.fechaVencimiento.localeCompare(b.fechaVencimiento))
  const idsLotes = loteId ? [loteId] : lotes.map((l) => l.id)
  const todos = db.movimientos.filter((m) => idsLotes.includes(m.loteId)).sort((a, b) => a.fecha.localeCompare(b.fecha))
  const dia = (iso: string) => toISODate(new Date(iso))
  const antes = todos.filter((m) => dia(m.fecha) < desde)
  const periodo = todos.filter((m) => dia(m.fecha) >= desde && dia(m.fecha) <= hasta)
  const kIni = antes.reduce((s, m) => s + m.cantidad, 0)
  const kIn = periodo.filter((m) => m.cantidad > 0).reduce((s, m) => s + m.cantidad, 0)
  const kOut = periodo.filter((m) => m.cantidad < 0).reduce((s, m) => s - m.cantidad, 0)
  const kFin = kIni + kIn - kOut
  let saldo = kIni
  const filas = periodo.map((m) => {
    saldo += m.cantidad
    return { m, saldo: loteId ? m.saldoLote : saldo }
  })
  const etiquetaAlcance = loteId ? `lote ${lotes.find((l) => l.id === loteId)?.codigo}` : 'todos los lotes'

  const exportar = () => {
    const cab = ['Fecha y hora', 'Movimiento', 'Documento o motivo', 'Lote', 'Responsable', 'Entrada', 'Salida', 'Saldo']
    const rows = filas.map(({ m, saldo: s }) => [
      fechaHora(m.fecha), api.etiquetaMovimiento[m.tipo], [m.documento, m.motivo].filter(Boolean).join(' · '), api.lote(m.loteId).codigo,
      api.usuario(m.usuarioId)?.nombre ?? '', m.cantidad > 0 ? m.cantidad : '', m.cantidad < 0 ? -m.cantidad : '', s,
    ])
    const csv = [cab, ...rows].map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\n')
    const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `kardex-${producto.nombreComercial.replace(/\s+/g, '-').toLowerCase()}-${desde}-${hasta}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <Dialog open onClose={cerrar} maxWidth="lg" fullWidth>
      <DialogTitle sx={{ display: 'flex', alignItems: 'flex-start', gap: 2, pb: 1 }}>
        <Box sx={{ flex: 1 }}>
          <Typography sx={{ fontSize: 12.5, color: c.mu }}>Kardex · {fecha(desde)} – {fecha(hasta)}</Typography>
          <Typography sx={{ fontSize: 20, fontWeight: 600 }}>{producto.nombreComercial}</Typography>
          <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap', mt: 0.5 }}>
            {producto.principios.map((x) => <Tag key={x.nombre}>{x.nombre} {String(x.concentracion).replace('.', ',')} {x.unidad}</Tag>)}
          </Box>
          <Typography sx={{ fontSize: 12.5, color: c.mu, mt: 1 }}>
            Presentación {producto.formaFarmaceutica} · {producto.presentacion} · {producto.laboratorio} · INVIMA {producto.registroInvima} · EAN <Mono>{producto.ean}</Mono>
          </Typography>
        </Box>
        <Button size="small" startIcon={<PrintOutlined />} onClick={() => window.print()}>Imprimir</Button>
        <Button size="small" startIcon={<FileDownloadOutlined />} onClick={exportar}>Excel</Button>
        <IconButton aria-label="Cerrar" onClick={cerrar}><CloseRounded /></IconButton>
      </DialogTitle>
      <DialogContent sx={{ display: 'grid', gap: 2 }}>
        <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
          <TextField type="date" size="small" label="Desde" value={desde} onChange={(e) => setDesde(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
          <TextField type="date" size="small" label="Hasta" value={hasta} onChange={(e) => setHasta(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
          <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap' }}>
            <Chip label="Todos los lotes" color={!loteId ? 'primary' : 'default'} onClick={() => setLoteId(null)} />
            {lotes.map((l) => <Chip key={l.id} label={`${l.codigo} · ${l.estado}`} color={loteId === l.id ? 'primary' : 'default'} variant={loteId === l.id ? 'filled' : 'outlined'} onClick={() => setLoteId(l.id)} />)}
          </Box>
        </Box>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' }, border: `1px solid ${c.bd}`, borderRadius: '10px', overflow: 'hidden' }}>
          {[
            [`Saldo inicial · ${etiquetaAlcance}`, kIni, c.tx],
            ['Entradas', `+${kIn}`, c.ok],
            ['Salidas, ajustes y devoluciones', `−${kOut}`, c.ba],
            [`Saldo final · ${etiquetaAlcance}`, kFin, c.tx],
          ].map(([t, v, col], i) => (
            <Box key={i} sx={{ p: 1.75, borderLeft: i ? `1px solid ${c.bd2}` : 0 }}>
              <Typography sx={{ fontSize: 12, color: c.mu }}>{t}</Typography>
              <Typography sx={{ fontSize: 22, fontWeight: 600, color: col as string }}>{v}</Typography>
            </Box>
          ))}
        </Box>
        <Box sx={{ overflowX: 'auto', border: `1px solid ${c.bd}`, borderRadius: '10px' }}>
          <Table size="small">
            <TableHead>
              <TableRow><TableCell>Fecha y hora</TableCell><TableCell>Movimiento</TableCell><TableCell>Documento o motivo</TableCell><TableCell>Lote</TableCell><TableCell>Responsable</TableCell><TableCell align="right">Entrada</TableCell><TableCell align="right">Salida</TableCell><TableCell align="right">Saldo {loteId ? 'lote' : 'producto'}</TableCell></TableRow>
            </TableHead>
            <TableBody>
              <TableRow><TableCell>{fecha(desde)}</TableCell><TableCell colSpan={6} sx={{ color: c.mu }}>Saldo inicial del periodo</TableCell><TableCell align="right"><b>{kIni}</b></TableCell></TableRow>
              {filas.map(({ m, saldo: s }) => (
                <TableRow key={m.id}>
                  <TableCell>{fechaHora(m.fecha)}</TableCell>
                  <TableCell>{api.etiquetaMovimiento[m.tipo]}</TableCell>
                  <TableCell>{[m.documento, m.motivo].filter(Boolean).join(' · ')}</TableCell>
                  <TableCell><Mono>{api.lote(m.loteId).codigo}</Mono></TableCell>
                  <TableCell>{api.usuario(m.usuarioId)?.nombre}</TableCell>
                  <TableCell align="right" sx={{ color: c.ok }}>{m.cantidad > 0 ? `+${m.cantidad}` : ''}</TableCell>
                  <TableCell align="right" sx={{ color: c.ba }}>{m.cantidad < 0 ? `−${-m.cantidad}` : ''}</TableCell>
                  <TableCell align="right">{s}</TableCell>
                </TableRow>
              ))}
              <TableRow><TableCell>{fecha(hasta)}</TableCell><TableCell colSpan={4} sx={{ color: c.mu }}>Saldo final del periodo</TableCell><TableCell align="right" sx={{ color: c.ok }}>+{kIn}</TableCell><TableCell align="right" sx={{ color: c.ba }}>−{kOut}</TableCell><TableCell align="right"><b>{kFin}</b></TableCell></TableRow>
            </TableBody>
          </Table>
        </Box>
        <Typography sx={{ fontSize: 12.5, color: c.mu }}>Nada se edita ni se borra: un error se corrige con un ajuste del regente.</Typography>
      </DialogContent>
    </Dialog>
  )
}
