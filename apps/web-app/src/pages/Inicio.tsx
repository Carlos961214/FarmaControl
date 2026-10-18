import { Link as RouterLink } from 'react-router-dom'
import { Box, Button, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material'
import { c } from '../theme'
import { useUsuario } from '../auth/AuthContext'
import * as api from '../api/store'
import { Encabezado, Indicadores, Inicial, Mono, Panel, Tag, Vacio, Vence } from '../components/ui'
import { diasEntre, diasRestantes, fecha, fechaLarga, hora, hoyISO, toISODate } from '../utils/formato'

export default function Inicio() {
  const usuario = useUsuario()
  const db = api.useDb()
  const hoy = hoyISO()
  const saludo = new Date().getHours() < 12 ? 'Buenos días' : new Date().getHours() < 19 ? 'Buenas tardes' : 'Buenas noches'

  const activos = db.productos.filter((p) => p.activo)
  const totalCajas = activos.reduce((s, p) => s + api.stock(p.id).total, 0)
  const porVencer = db.lotes.filter((l) => api.conAviso(l) && l.cantidad > 0).sort((a, b) => a.fechaVencimiento.localeCompare(b.fechaVencimiento))
  const cuarentena = db.lotes.filter((l) => l.estado === 'cuarentena' && l.cantidad > 0)
  const salidasHoy = db.movimientos.filter((m) => m.tipo === 'salida' && toISODate(new Date(m.fecha)) === hoy).reduce((s, m) => s - m.cantidad, 0)
  const actividad = db.movimientos.filter((m) => toISODate(new Date(m.fecha)) === hoy).sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 6)

  // Tareas que asigna el sistema según el rol
  const tareas: { titulo: string; detalle: string; atraso: number; accion?: { texto: string; onClick?: () => void; ruta?: string } }[] = []
  for (const l of cuarentena.filter((x) => !x.separadoEn)) {
    const p = api.producto(l.productoId)
    const atraso = Math.max(0, diasEntre(l.cuarentenaDesde ?? hoy, hoy) - db.configuracion.diasPlazoSeparacion)
    if (usuario.rol === 'auxiliar' || usuario.rol === 'regente') {
      tareas.push({
        titulo: `Separar ${p.nombreComercial} · ${l.codigo}`,
        detalle: `Llévalo al área de cuarentena · ${l.cantidad} cajas · vence ${fecha(l.fechaVencimiento)}`,
        atraso,
        accion: { texto: 'Confirmar separación', onClick: () => api.confirmarSeparacion(l.id, usuario.id) },
      })
    }
  }
  if (usuario.rol !== 'auxiliar') {
    for (const f of db.faltantes.filter((x) => x.estado === 'abierto')) {
      const l = api.lote(f.loteId)
      tareas.push({ titulo: `Contar ${api.producto(l.productoId).nombreComercial} · ${l.codigo}`, detalle: 'Faltante reportado en mostrador. Cuenta y registra el ajuste.', atraso: 0, accion: { texto: 'Ir a ajustes', ruta: '/ajustes' } })
    }
    for (const l of db.lotes.filter((x) => (x.estado === 'cuarentena' || x.estado === 'vencido') && x.cantidad > 0)) {
      tareas.push({ titulo: `Devolver ${api.producto(l.productoId).nombreComercial} · ${l.codigo}`, detalle: `${l.cantidad} cajas · ${l.estado === 'vencido' ? 'vencido en la farmacia' : `a más tardar ${fecha(api.devolverAMasTardar(l))}`}`, atraso: l.estado === 'vencido' ? -diasRestantes(l.fechaVencimiento) : 0, accion: { texto: 'Registrar devolución', ruta: '/cuarentena' } })
    }
  }

  return (
    <>
      <Encabezado
        antetitulo={fechaLarga()}
        titulo={`${saludo}, ${usuario.nombre.split(' ')[0]}`}
        acciones={usuario.rol !== 'regente' && (
          <>
            <Button component={RouterLink} to="/entrada" variant="outlined">Registrar entrada</Button>
            <Button component={RouterLink} to="/vender" variant="contained">Vender</Button>
          </>
        )}
      />
      <Indicadores
        items={[
          { etiqueta: 'Cajas en inventario', valor: totalCajas, nota: `${activos.length} productos` },
          { etiqueta: `Lotes que vencen en ${db.configuracion.diasAvisoVencimiento} días o menos`, valor: porVencer.length, nota: porVencer.map((l) => l.codigo).join(' y ') || 'Ninguno', tono: porVencer.length ? 'wa' : undefined },
          { etiqueta: 'Lotes en cuarentena', valor: cuarentena.length, nota: cuarentena.map((l) => `${l.codigo}${l.separadoEn ? '' : ' · sin separar'}`).join(', ') || 'Ninguno', tono: cuarentena.length ? 'ba' : undefined },
          { etiqueta: 'Salidas hoy', valor: salidasHoy, nota: '0 fuera de FEFO' },
        ]}
      />
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1.4fr 1fr' }, gap: 2.5, alignItems: 'start' }}>
        <Box sx={{ display: 'grid', gap: 2.5 }}>
          <Panel titulo="Por hacer hoy" subtitulo="Tareas que te asigna el sistema" sinPadding>
            {tareas.length === 0 && <Vacio>No tienes tareas pendientes.</Vacio>}
            {tareas.map((t) => (
              <Box key={t.titulo} sx={{ display: 'flex', alignItems: 'center', gap: 1.75, px: 2.25, py: 1.75, borderBottom: `1px solid ${c.bd2}`, '&:last-child': { borderBottom: 0 }, flexWrap: 'wrap' }}>
                <Inicial texto={t.titulo.split(' ')[1] ?? 'T'} />
                <Box sx={{ flex: 1, minWidth: 200 }}>
                  <Typography sx={{ fontWeight: 500 }}>{t.titulo}</Typography>
                  <Typography sx={{ fontSize: 12.5, color: c.mu }}>{t.detalle}</Typography>
                </Box>
                {t.atraso > 0 && <Tag tono="ba">Atrasado {t.atraso} {t.atraso === 1 ? 'día' : 'días'}</Tag>}
                {t.accion && (t.accion.ruta
                  ? <Button component={RouterLink} to={t.accion.ruta} size="small" variant="outlined">{t.accion.texto}</Button>
                  : <Button size="small" variant="contained" onClick={t.accion.onClick}>{t.accion.texto}</Button>)}
              </Box>
            ))}
          </Panel>
          <Panel titulo="Próximos a vencer" subtitulo={`Aviso desde ${db.configuracion.diasAvisoVencimiento} días · cuarentena a los ${db.configuracion.diasCuarentena}`} acciones={<Button component={RouterLink} to="/inventario?filtro=con_aviso" size="small">Ver inventario</Button>} sinPadding>
            {porVencer.length === 0 ? <Vacio>Ningún lote vence pronto.</Vacio> : (
              <Box sx={{ overflowX: 'auto' }}>
                <Table size="small">
                  <TableHead><TableRow><TableCell>Producto</TableCell><TableCell>Lote</TableCell><TableCell>Vence</TableCell><TableCell>Días</TableCell><TableCell align="right">Cajas</TableCell></TableRow></TableHead>
                  <TableBody>
                    {porVencer.map((l) => (
                      <TableRow key={l.id}>
                        <TableCell>{api.producto(l.productoId).nombreComercial}</TableCell>
                        <TableCell><Mono>{l.codigo}</Mono></TableCell>
                        <TableCell>{fecha(l.fechaVencimiento)}</TableCell>
                        <TableCell><Vence lote={l} /></TableCell>
                        <TableCell align="right">{l.cantidad}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Box>
            )}
          </Panel>
        </Box>
        <Panel titulo="Actividad de hoy" sinPadding>
          {actividad.length === 0 && <Vacio>Todavía no hay movimientos hoy.</Vacio>}
          {actividad.map((m) => {
            const l = api.lote(m.loteId)
            const p = api.producto(l.productoId)
            return (
              <Box key={m.id} sx={{ display: 'flex', gap: 1.75, px: 2.25, py: 1.5, borderBottom: `1px solid ${c.bd2}`, '&:last-child': { borderBottom: 0 } }}>
                <Mono sx={{ color: c.mu, pt: '2px' }}>{hora(m.fecha)}</Mono>
                <Box>
                  <Typography sx={{ fontWeight: 500, fontSize: 13.5 }}>{api.etiquetaMovimiento[m.tipo]} · {p.nombreComercial}</Typography>
                  <Typography sx={{ fontSize: 12.5, color: c.mu }}>
                    {Math.abs(m.cantidad)} cajas de {l.codigo}{m.documento ? ` · ${m.documento}` : ''} · {api.usuario(m.usuarioId)?.nombre.split(' ').slice(0, 1).join('')}
                  </Typography>
                </Box>
              </Box>
            )
          })}
        </Panel>
      </Box>
    </>
  )
}
