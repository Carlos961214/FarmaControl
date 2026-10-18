import { useState } from 'react'
import { Link as RouterLink, useNavigate } from 'react-router-dom'
import {
  Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Snackbar, Switch, Tab, Table, TableBody,
  TableCell, TableHead, TableRow, Tabs, TextField, Typography,
} from '@mui/material'
import AddRounded from '@mui/icons-material/AddRounded'
import { c } from '../theme'
import * as api from '../api/store'
import { ApiError, type MotivoApagado, type Producto } from '../api/types'
import { MOTIVOS_APAGADO } from '../api/store'
import { Encabezado, Inicial, Mono, Panel, Tag, Vacio } from '../components/ui'
import { cop } from '../utils/formato'


export default function Catalogo() {
  const db = api.useDb()
  const nav = useNavigate()
  const [filtro, setFiltro] = useState<'activos' | 'apagados' | 'todos'>('activos')
  const [apagar, setApagar] = useState<Producto | null>(null)
  const [motivo, setMotivo] = useState<MotivoApagado>('retiro_laboratorio')
  const [msg, setMsg] = useState<string | null>(null)
  const [precio, setPrecio] = useState<{ p: Producto; valor: string } | null>(null)

  const noVendible = (p: Producto) => !p.aLaVenta || !p.invimaVigente
  const lista = db.productos.filter((p) => (filtro === 'todos' ? true : filtro === 'apagados' ? p.activo && noVendible(p) : p.activo))
  const nOff = db.productos.filter((p) => p.activo && noVendible(p)).length

  const intentar = (fn: () => void, ok: string) => {
    try {
      fn()
      setMsg(ok)
    } catch (e) {
      setMsg((e as ApiError).message)
    }
  }

  const alternarVenta = (p: Producto) => {
    if (p.aLaVenta) {
      setMotivo('retiro_laboratorio')
      setApagar(p)
    } else intentar(() => api.editarProducto(p.id, { aLaVenta: true }), `${p.nombreComercial} encendido para la venta.`)
  }

  return (
    <>
      <Encabezado
        titulo="Catálogo"
        descripcion={`${db.productos.filter((p) => p.activo).length} productos activos. Aquí se fija el precio y se enciende o apaga cada producto para la venta.`}
        acciones={<Button component={RouterLink} to="/catalogo/nuevo" variant="contained" startIcon={<AddRounded />}>Nuevo producto</Button>}
      />
      <Panel sinPadding>
        <Tabs value={filtro} onChange={(_, v) => setFiltro(v)} sx={{ px: 1, borderBottom: `1px solid ${c.bd2}`, minHeight: 44, '& .MuiTab-root': { minHeight: 44, fontSize: 13.5 } }}>
          <Tab value="activos" label="Activos" />
          <Tab value="apagados" label={`Apagados ${nOff}`} />
          <Tab value="todos" label={`Todos ${db.productos.length}`} />
        </Tabs>
        <Box sx={{ overflowX: 'auto' }}>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Producto</TableCell><TableCell>Principios activos</TableCell><TableCell>Registro INVIMA</TableCell>
                <TableCell>Código de barras</TableCell><TableCell align="right">Precio</TableCell><TableCell align="right">Cajas</TableCell><TableCell>A la venta</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {lista.map((p) => (
                <TableRow key={p.id} sx={{ opacity: p.activo ? 1 : 0.55 }}>
                  <TableCell>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, cursor: 'pointer' }} onClick={() => nav(`/catalogo/${p.id}`)}>
                      <Inicial texto={p.nombreComercial} />
                      <Box>
                        <Typography sx={{ fontWeight: 500, color: c.tx }}>{p.nombreComercial}</Typography>
                        <Typography sx={{ fontSize: 12, color: c.mu }}>{p.formaFarmaceutica} · {p.presentacion}{!p.activo ? ' · desactivado' : ''}</Typography>
                      </Box>
                    </Box>
                  </TableCell>
                  <TableCell>{p.principios.map((x) => <Box key={x.nombre} sx={{ fontSize: 13 }}>{x.nombre} {String(x.concentracion).replace('.', ',')} {x.unidad}</Box>)}</TableCell>
                  <TableCell>
                    <Mono>{p.registroInvima}</Mono>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mt: 0.25 }}>
                      <Switch size="small" checked={p.invimaVigente} onChange={() => intentar(() => api.editarProducto(p.id, { invimaVigente: !p.invimaVigente }), `Registro INVIMA de ${p.nombreComercial} marcado como ${p.invimaVigente ? 'no vigente' : 'vigente'}.`)} slotProps={{ input: { 'aria-label': `Registro INVIMA vigente de ${p.nombreComercial}` } }} />
                      {p.invimaVigente ? <Tag tono="ok">Vigente</Tag> : <Tag tono="ba">No vigente</Tag>}
                    </Box>
                  </TableCell>
                  <TableCell><Mono>{p.ean}</Mono></TableCell>
                  <TableCell align="right">
                    <Button size="small" variant="text" onClick={() => setPrecio({ p, valor: String(p.precioVenta) })} sx={{ color: c.tx, fontWeight: 500 }}>{cop(p.precioVenta)}</Button>
                  </TableCell>
                  <TableCell align="right">{api.stock(p.id).total}</TableCell>
                  <TableCell>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                      <Switch checked={p.aLaVenta} onChange={() => alternarVenta(p)} slotProps={{ input: { 'aria-label': `A la venta ${p.nombreComercial}` } }} />
                      <Box>
                        <Typography sx={{ fontSize: 13, fontWeight: 500, color: p.aLaVenta ? c.ok : c.ba }}>{p.aLaVenta ? 'Encendido' : 'Apagado'}</Typography>
                        {!p.aLaVenta && p.motivoApagado && <Typography sx={{ fontSize: 11.5, color: c.mu }}>{MOTIVOS_APAGADO[p.motivoApagado]}</Typography>}
                        {p.aLaVenta && !p.invimaVigente && <Typography sx={{ fontSize: 11.5, color: c.ba }}>No se vende: INVIMA</Typography>}
                      </Box>
                    </Box>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {lista.length === 0 && <Vacio>No hay productos en esta vista.</Vacio>}
        </Box>
      </Panel>
      <Typography sx={{ fontSize: 12.5, color: c.mu }}>
        Un producto apagado o con el registro INVIMA no vigente no se puede vender: al escanearlo, la pantalla de venta dice «no vender». Un producto con movimientos no se elimina: se desactiva y su historial se conserva.
      </Typography>

      <Dialog open={!!apagar} onClose={() => setApagar(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontSize: 17 }}>Apagar {apagar?.nombreComercial}</DialogTitle>
        <DialogContent>
          <Typography sx={{ fontSize: 13.5, color: c.mu, mb: 2 }}>Apágalo cuando no se deba vender por un motivo distinto a la rotación.</Typography>
          <TextField select fullWidth size="small" label="Motivo del apagado" value={motivo} onChange={(e) => setMotivo(e.target.value as MotivoApagado)}>
            {Object.entries(MOTIVOS_APAGADO).map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}
          </TextField>
          <Alert severity="warning" sx={{ mt: 2 }}>Se mostrará al vender: «Producto apagado: no vender».</Alert>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setApagar(null)}>Cancelar</Button>
          <Button color="error" variant="contained" onClick={() => { const p = apagar!; setApagar(null); intentar(() => api.editarProducto(p.id, { aLaVenta: false, motivoApagado: motivo }), `${p.nombreComercial} apagado para la venta.`) }}>Apagar</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={!!precio} onClose={() => setPrecio(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontSize: 17 }}>Precio de {precio?.p.nombreComercial}</DialogTitle>
        <DialogContent>
          <TextField autoFocus fullWidth size="small" label="Precio de venta por caja" helperText="IVA incluido. Es el precio que sale al vender." value={precio?.valor ?? ''} onChange={(e) => precio && setPrecio({ ...precio, valor: e.target.value.replace(/\D/g, '') })} sx={{ mt: 1 }} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPrecio(null)}>Cancelar</Button>
          <Button variant="contained" onClick={() => { const pr = precio!; setPrecio(null); intentar(() => api.editarProducto(pr.p.id, { precioVenta: Number(pr.valor) }), `Precio de ${pr.p.nombreComercial} actualizado a ${cop(Number(pr.valor))}.`) }}>Guardar precio</Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={!!msg} autoHideDuration={3500} onClose={() => setMsg(null)} message={msg} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }} />
    </>
  )
}
