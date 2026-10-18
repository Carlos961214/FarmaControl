import { useState } from 'react'
import { Alert, Box, Button, IconButton, MenuItem, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from '@mui/material'
import RemoveRounded from '@mui/icons-material/RemoveRounded'
import AddRounded from '@mui/icons-material/AddRounded'
import { c } from '../theme'
import { useUsuario } from '../auth/AuthContext'
import * as api from '../api/store'
import { ApiError, type MotivoAjuste } from '../api/types'
import { Cantidad, Encabezado, Mono, Panel, Tag, Vacio } from '../components/ui'
import { fecha, fechaHora, hoyISO } from '../utils/formato'

export default function Ajustes() {
  const usuario = useUsuario()
  const db = api.useDb()
  const lotes = db.lotes.filter((l) => l.estado === 'disponible' && (l.cantidad > 0 || l.retenido)).sort((a, b) => {
    const pa = api.producto(a.productoId).nombreComercial
    const pb = api.producto(b.productoId).nombreComercial
    return pa.localeCompare(pb) || a.fechaVencimiento.localeCompare(b.fechaVencimiento)
  })
  const [conteo, setConteo] = useState<Record<string, number>>({})
  const contado = (id: string, sistema: number) => conteo[id] ?? sistema
  const diferencias = lotes.filter((l) => contado(l.id, l.cantidad) !== l.cantidad)
  const actaNum = `AC-${String(15 + db.movimientos.filter((m) => m.tipo === 'ajuste').length - 1).padStart(3, '0')}`

  const [loteId, setLoteId] = useState('')
  const [tipo, setTipo] = useState<'faltante' | 'sobrante'>('faltante')
  const [cajas, setCajas] = useState('')
  const [motivo, setMotivo] = useState<MotivoAjuste>('faltante_conteo')
  const [soporte, setSoporte] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [hecho, setHecho] = useState<string | null>(null)

  const desdeConteo = (id: string) => {
    const l = api.lote(id)
    const dif = contado(id, l.cantidad) - l.cantidad
    setLoteId(id)
    setTipo(dif < 0 ? 'faltante' : 'sobrante')
    setCajas(String(Math.abs(dif)))
    setMotivo(dif < 0 ? 'faltante_conteo' : 'sobrante_conteo')
    setSoporte(`Acta ${actaNum}`)
    setHecho(null)
  }

  const guardar = () => {
    setError(null)
    const n = Number(cajas) * (tipo === 'faltante' ? -1 : 1)
    try {
      api.registrarAjuste({ loteId, cantidad: n, motivo, soporte }, usuario.id)
      const l = api.lote(loteId)
      setHecho(`Ajuste de ${api.textoCantidad(n)} cajas en ${l.codigo} registrado en el kardex.`)
      setConteo((x) => { const y = { ...x }; delete y[loteId]; return y })
      setLoteId(''); setCajas(''); setSoporte('')
    } catch (e) {
      setError((e as ApiError).message)
    }
  }

  const recientes = db.movimientos.filter((m) => m.tipo === 'ajuste').sort((a, b) => b.fecha.localeCompare(a.fecha))

  return (
    <>
      <Encabezado titulo="Ajustes y conteo físico" descripcion="Cuando el estante y el sistema no coinciden, cuentas y registras un ajuste. Queda en el kardex con tu nombre, el motivo y el soporte." />
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1.4fr 1fr' }, gap: 2.5, alignItems: 'start' }}>
        <Panel titulo="Conteo físico" subtitulo={`Acta ${actaNum} · ${fecha(hoyISO())} · lotes disponibles`} acciones={<Typography sx={{ fontSize: 12.5, color: diferencias.length ? c.ba : c.ok }}>{diferencias.length ? `${diferencias.length} lote con diferencia` : 'Sin diferencias'}</Typography>} sinPadding>
          <Box sx={{ overflowX: 'auto' }}>
            <Table size="small">
              <TableHead><TableRow><TableCell>Producto</TableCell><TableCell>Lote</TableCell><TableCell align="right">Sistema</TableCell><TableCell align="center">Contado</TableCell><TableCell align="right">Diferencia</TableCell><TableCell /></TableRow></TableHead>
              <TableBody>
                {lotes.map((l) => {
                  const p = api.producto(l.productoId)
                  const n = contado(l.id, l.cantidad)
                  const dif = n - l.cantidad
                  const faltante = db.faltantes.find((f) => f.loteId === l.id && f.estado === 'abierto')
                  return (
                    <TableRow key={l.id}>
                      <TableCell>
                        {p.nombreComercial}
                        {faltante && <Box sx={{ mt: 0.25 }}><Tag tono="in">Faltante reportado · {api.usuario(faltante.reportadoPor)?.nombre.split(' ')[0]} · {fechaHora(faltante.reportadoEn).split(' · ')[1]}</Tag></Box>}
                      </TableCell>
                      <TableCell><Mono>{l.codigo}</Mono></TableCell>
                      <TableCell align="right">{l.cantidad}</TableCell>
                      <TableCell align="center">
                        <Box sx={{ display: 'inline-flex', alignItems: 'center', border: `1px solid ${c.bd}`, borderRadius: '6px' }}>
                          <IconButton size="small" aria-label="Restar" onClick={() => setConteo((x) => ({ ...x, [l.id]: Math.max(0, n - 1) }))}><RemoveRounded sx={{ fontSize: 16 }} /></IconButton>
                          <Box sx={{ minWidth: 28, textAlign: 'center', fontWeight: 500 }}>{n}</Box>
                          <IconButton size="small" aria-label="Sumar" onClick={() => setConteo((x) => ({ ...x, [l.id]: n + 1 }))}><AddRounded sx={{ fontSize: 16 }} /></IconButton>
                        </Box>
                      </TableCell>
                      <TableCell align="right"><Cantidad n={dif} /></TableCell>
                      <TableCell>{dif !== 0 && <Button size="small" onClick={() => desdeConteo(l.id)}>Ajustar</Button>}</TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </Box>
        </Panel>

        <Panel titulo="Registrar ajuste">
          <Box sx={{ display: 'grid', gap: 2 }}>
            <TextField select size="small" label="Producto y lote" value={loteId} onChange={(e) => setLoteId(e.target.value)}>
              {lotes.map((l) => <MenuItem key={l.id} value={l.id}>{api.producto(l.productoId).nombreComercial} · {l.codigo} ({l.cantidad} cajas)</MenuItem>)}
            </TextField>
            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2 }}>
              <TextField select size="small" label="Tipo" value={tipo} onChange={(e) => setTipo(e.target.value as 'faltante' | 'sobrante')}>
                <MenuItem value="faltante">Faltante (−)</MenuItem>
                <MenuItem value="sobrante">Sobrante (+)</MenuItem>
              </TextField>
              <TextField size="small" label="Cajas" value={cajas} onChange={(e) => setCajas(e.target.value.replace(/\D/g, ''))} />
            </Box>
            <TextField select size="small" label="Motivo" value={motivo} onChange={(e) => setMotivo(e.target.value as MotivoAjuste)}>
              {Object.entries(api.MOTIVOS_AJUSTE).map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}
            </TextField>
            <TextField size="small" label="Soporte" placeholder="Acta AC-015 o foto" value={soporte} onChange={(e) => setSoporte(e.target.value)} />
            {error && <Alert severity="error" sx={{ py: 0 }}>{error}</Alert>}
            {hecho && <Alert severity="success" sx={{ py: 0 }}>{hecho}</Alert>}
            <Button variant="contained" disabled={!loteId || !Number(cajas) || !soporte.trim()} onClick={guardar}>
              {loteId && Number(cajas) ? `Registrar ajuste de ${tipo === 'faltante' ? '−' : '+'}${cajas}` : 'Registrar ajuste'}
            </Button>
          </Box>
        </Panel>
      </Box>

      <Panel titulo="Ajustes recientes" sinPadding>
        <Box sx={{ overflowX: 'auto' }}>
          <Table>
            <TableHead><TableRow><TableCell>Fecha</TableCell><TableCell>Producto</TableCell><TableCell>Lote</TableCell><TableCell align="right">Cajas</TableCell><TableCell>Motivo</TableCell><TableCell>Soporte</TableCell><TableCell>Regente</TableCell></TableRow></TableHead>
            <TableBody>
              {recientes.map((m) => {
                const l = api.lote(m.loteId)
                return (
                  <TableRow key={m.id}>
                    <TableCell>{fechaHora(m.fecha)}</TableCell>
                    <TableCell>{api.producto(l.productoId).nombreComercial}</TableCell>
                    <TableCell><Mono>{l.codigo}</Mono></TableCell>
                    <TableCell align="right"><Cantidad n={m.cantidad} /></TableCell>
                    <TableCell>{m.motivo}</TableCell>
                    <TableCell>{m.documento}</TableCell>
                    <TableCell>{api.usuario(m.usuarioId)?.nombre}</TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
          {recientes.length === 0 && <Vacio>Sin ajustes.</Vacio>}
        </Box>
      </Panel>
    </>
  )
}
