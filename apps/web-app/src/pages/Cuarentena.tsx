import { useState } from 'react'
import {
  Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Snackbar, Table, TableBody, TableCell, TableHead, TableRow,
  TextField, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material'
import { c } from '../theme'
import { useUsuario } from '../auth/AuthContext'
import * as api from '../api/store'
import { lotesHistoricos } from '../data/demo'
import { ApiError, type Lote } from '../api/types'
import { Encabezado, Inicial, Mono, Panel, Tag, Vacio } from '../components/ui'
import { diasEntre, diasRestantes, fecha, hoyISO } from '../utils/formato'

export default function Cuarentena() {
  const usuario = useUsuario()
  const db = api.useDb()
  const hoy = hoyISO()
  const lotes = db.lotes
    .filter((l) => (l.estado === 'cuarentena' || l.estado === 'vencido') && l.cantidad > 0)
    .sort((a, b) => a.fechaVencimiento.localeCompare(b.fechaVencimiento))
  const [sel, setSel] = useState<string | null>(null)
  const elegido = lotes.find((l) => l.id === sel) ?? lotes[0]
  const [destino, setDestino] = useState<'proveedor' | 'bodega'>('proveedor')
  const [soporte, setSoporte] = useState('')
  const [cajas, setCajas] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [acta, setActa] = useState<{ incidenteId: string; valor: string } | null>(null)

  const cajasN = cajas === '' ? elegido?.cantidad ?? 0 : Number(cajas)

  const devolver = () => {
    if (!elegido) return
    setError(null)
    try {
      api.registrarDevolucion({ loteId: elegido.id, destino, documentoSoporte: soporte, cajas: cajasN }, usuario.id)
      setMsg(`Devolución registrada: ${cajasN} cajas de ${elegido.codigo}.`)
      setSoporte(''); setCajas(''); setSel(null)
    } catch (e) {
      setError((e as ApiError).message)
    }
  }

  const pasos = [
    ['30 DÍAS ANTES', 'Pasa a cuarentena', 'Automático. El lote se bloquea para dispensar.'],
    [`${db.configuracion.diasPlazoSeparacion} DÍA DESPUÉS`, 'El auxiliar lo separa', 'Si no lo confirma, se avisa al regente cada día.'],
    [`${db.configuracion.diasEscalarAdmin} DÍAS ANTES`, 'El regente lo devuelve', 'Si no hay devolución, se avisa también al administrador.'],
    ['DÍA DEL VENCIMIENTO', 'Incidente', 'Queda registrado y el administrador lo cierra con el acta.'],
  ]

  const incidentesSinSaldo = db.incidentes.filter((i) => i.estado === 'abierto' && api.lote(i.loteId).cantidad === 0)

  return (
    <>
      <Encabezado
        titulo="Cuarentena y devolución"
        descripcion={`Nada se vence en la farmacia. A ${db.configuracion.diasCuarentena} días del vencimiento el lote se bloquea y solo sale por devolución al proveedor o a la bodega.`}
      />
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1.4fr 1fr' }, gap: 2.5, alignItems: 'start' }}>
        <Box sx={{ display: 'grid', gap: 2.5 }}>
          {lotes.length === 0 && <Panel><Vacio>No hay lotes en cuarentena.</Vacio></Panel>}
          {lotes.map((l) => <TarjetaLote key={l.id} lote={l} activo={elegido?.id === l.id} onElegir={() => { setSel(l.id); setCajas('') }} hoy={hoy} />)}
          {incidentesSinSaldo.map((i) => {
            const l = api.lote(i.loteId)
            return (
              <Alert key={i.id} severity="warning" action={usuario.rol === 'administrador' ? <Button size="small" onClick={() => setActa({ incidenteId: i.id, valor: '' })}>Cerrar con acta</Button> : undefined}>
                Incidente de {api.producto(l.productoId).nombreComercial} · {l.codigo}: cajas devueltas, falta cerrarlo con el acta{usuario.rol !== 'administrador' ? ' (lo cierra el administrador)' : ''}.
              </Alert>
            )
          })}
          <Panel titulo="Plazos y avisos" subtitulo="Si un paso no se cumple, el aviso sube al siguiente responsable.">
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(4, 1fr)' }, gap: 2 }}>
              {pasos.map(([cuando, que, detalle], i) => (
                <Box key={que}>
                  <Box sx={{ width: 24, height: 24, borderRadius: '50%', bgcolor: i === 3 ? c.ba : c.prs, color: i === 3 ? '#fff' : c.pr, display: 'grid', placeItems: 'center', fontSize: 12, fontWeight: 600, mb: 1 }}>{i + 1}</Box>
                  <Typography sx={{ fontSize: 11, letterSpacing: '.06em', color: c.mu }}>{cuando}</Typography>
                  <Typography sx={{ fontWeight: 600, fontSize: 13.5 }}>{que}</Typography>
                  <Typography sx={{ fontSize: 12.5, color: c.mu }}>{detalle}</Typography>
                </Box>
              ))}
            </Box>
          </Panel>
        </Box>

        <Panel titulo="Registrar devolución" subtitulo={elegido ? `${api.producto(elegido.productoId).nombreComercial} · lote ${elegido.codigo} · ${elegido.cantidad} cajas` : 'Elige un lote'}>
          {!elegido ? <Typography sx={{ color: c.mu }}>No hay lotes para devolver.</Typography> : (
            <Box sx={{ display: 'grid', gap: 2 }}>
              <ToggleButtonGroup exclusive fullWidth size="small" value={destino} onChange={(_, v) => v && setDestino(v)}>
                <ToggleButton value="proveedor">Proveedor</ToggleButton>
                <ToggleButton value="bodega">Bodega</ToggleButton>
              </ToggleButtonGroup>
              <TextField size="small" label="Documento de soporte" placeholder={destino === 'proveedor' ? 'Nota crédito 0432' : 'Remisión B-113'} value={soporte} onChange={(e) => setSoporte(e.target.value)} />
              <TextField size="small" label="Cajas a devolver" value={cajas === '' ? String(elegido.cantidad) : cajas} onChange={(e) => setCajas(e.target.value.replace(/\D/g, ''))} />
              <Typography sx={{ fontSize: 12.5, color: c.mu }}>
                {cajasN === elegido.cantidad ? `Al guardar, ${elegido.codigo} queda en 0 cajas y en estado Devuelto.` : `Quedarán ${elegido.cantidad - cajasN} cajas en cuarentena.`}
              </Typography>
              {error && <Alert severity="error" sx={{ py: 0 }}>{error}</Alert>}
              <Button variant="contained" disabled={!soporte.trim() || !cajasN || usuario.rol === 'auxiliar'} onClick={devolver}>Registrar devolución</Button>
            </Box>
          )}
        </Panel>
      </Box>

      <Panel titulo="Devueltos recientemente" sinPadding>
        <Box sx={{ overflowX: 'auto' }}>
          <Table>
            <TableHead><TableRow><TableCell>Fecha</TableCell><TableCell>Producto</TableCell><TableCell>Lote</TableCell><TableCell align="right">Cajas</TableCell><TableCell>Destino</TableCell><TableCell>Soporte</TableCell><TableCell>Estado</TableCell></TableRow></TableHead>
            <TableBody>
              {[...db.devoluciones].sort((a, b) => b.fecha.localeCompare(a.fecha)).map((d) => {
                const l = db.lotes.find((x) => x.id === d.loteId)
                const info = l ? { producto: api.producto(l.productoId).nombreComercial, codigo: l.codigo } : lotesHistoricos[d.loteId]
                return (
                  <TableRow key={d.id}>
                    <TableCell>{fecha(d.fecha)}</TableCell>
                    <TableCell>{info?.producto}</TableCell>
                    <TableCell><Mono>{info?.codigo}</Mono></TableCell>
                    <TableCell align="right">{d.cantidad}</TableCell>
                    <TableCell sx={{ textTransform: 'capitalize' }}>{d.destino}</TableCell>
                    <TableCell>{d.documentoSoporte}</TableCell>
                    <TableCell><Tag>{l && l.cantidad > 0 ? 'Parcial' : 'Devuelto'}</Tag></TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </Box>
      </Panel>

      <Dialog open={!!acta} onClose={() => setActa(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontSize: 17 }}>Cerrar incidente</DialogTitle>
        <DialogContent>
          <TextField autoFocus fullWidth size="small" label="Número del acta" value={acta?.valor ?? ''} onChange={(e) => acta && setActa({ ...acta, valor: e.target.value })} sx={{ mt: 1 }} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setActa(null)}>Cancelar</Button>
          <Button variant="contained" onClick={() => { try { api.cerrarIncidente(acta!.incidenteId, acta!.valor); setMsg('Incidente cerrado.') } catch (e) { setMsg((e as ApiError).message) } setActa(null) }}>Cerrar incidente</Button>
        </DialogActions>
      </Dialog>
      <Snackbar open={!!msg} autoHideDuration={3500} onClose={() => setMsg(null)} message={msg} />
    </>
  )
}

function TarjetaLote({ lote: l, activo, onElegir, hoy }: { lote: Lote; activo: boolean; onElegir: () => void; hoy: string }) {
  const usuario = useUsuario()
  const db = api.useDb()
  const p = api.producto(l.productoId)
  const d = diasRestantes(l.fechaVencimiento)
  const vencido = l.estado === 'vencido'
  const plazoSeparar = db.configuracion.diasPlazoSeparacion
  const atraso = l.cuarentenaDesde ? diasEntre(l.cuarentenaDesde, hoy) - plazoSeparar : 0
  const incidente = db.incidentes.find((i) => i.loteId === l.id && i.estado === 'abierto')
  return (
    <Box onClick={onElegir} sx={{ bgcolor: '#fff', border: `1px solid ${activo ? c.pr : c.bd}`, boxShadow: activo ? '0 0 0 3px rgba(30,122,98,.12)' : 'none', borderRadius: '10px', p: 2.25, cursor: 'pointer' }}>
      <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center', mb: 1.75 }}>
        <Inicial texto={p.nombreComercial} size={36} />
        <Box sx={{ flex: 1 }}>
          <Typography sx={{ fontWeight: 600 }}>{p.nombreComercial} · {l.codigo}</Typography>
          <Typography sx={{ fontSize: 12.5, color: c.mu }}>{p.principios.map((x) => `${x.nombre} ${x.concentracion} ${x.unidad}`).join(' · ')} · {vencido ? 'venció' : 'vence'} {fecha(l.fechaVencimiento)}</Typography>
        </Box>
        {vencido ? <Tag tono="dk">Incidente</Tag> : <Tag tono="ba">{d} días</Tag>}
      </Box>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', sm: 'repeat(4, 1fr)' }, gap: 2 }}>
        <Dato t="Cajas" v={String(l.cantidad)} />
        <Dato
          t="Separación física"
          v={l.separadoEn ? `Separado ${fecha(l.separadoEn)}${l.separadoPor ? ` por ${api.usuario(l.separadoPor)?.nombre.split(' ').slice(0, 1).join('')}` : ''}` : `Pendiente desde el ${fecha(l.cuarentenaDesde ?? hoy).slice(0, 5)} · plazo ${plazoSeparar} día`}
          alerta={!l.separadoEn && atraso > 0}
        />
        <Dato t={vencido ? 'Escalado' : 'Avisos enviados'} v={vencido ? 'Al administrador' : atraso > 0 ? 'Regente y administrador' : 'Auxiliar'} />
        <Dato t={vencido ? 'Para cerrar' : 'Devolver a más tardar'} v={vencido ? (incidente ? 'Devolución y acta del incidente' : 'Devolución') : fecha(api.devolverAMasTardar(l))} />
      </Box>
      {!l.separadoEn && (
        <Button size="small" variant="outlined" sx={{ mt: 1.75 }} onClick={(e) => { e.stopPropagation(); api.confirmarSeparacion(l.id, usuario.id) }}>Confirmar separación</Button>
      )}
    </Box>
  )
}

function Dato({ t, v, alerta }: { t: string; v: string; alerta?: boolean }) {
  return (
    <Box>
      <Typography sx={{ fontSize: 12, color: c.mu }}>{t}</Typography>
      <Typography sx={{ fontSize: 13.5, color: alerta ? c.ba : c.tx, fontWeight: alerta ? 500 : 400 }}>{v}</Typography>
    </Box>
  )
}
