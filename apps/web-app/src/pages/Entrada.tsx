import { useState, type ReactNode } from 'react'
import { Link as RouterLink } from 'react-router-dom'
import { Alert, Autocomplete, Box, Button, TextField, Typography } from '@mui/material'
import { c } from '../theme'
import { useUsuario } from '../auth/AuthContext'
import * as api from '../api/store'
import { ApiError, type Producto } from '../api/types'
import { Encabezado, Inicial, Mono, Panel, Tag } from '../components/ui'
import { diasRestantes, fecha } from '../utils/formato'

export default function Entrada() {
  const usuario = useUsuario()
  const db = api.useDb()
  const [buscar, setBuscar] = useState('')
  const [producto, setProducto] = useState<Producto | null>(null)
  const [noEncontrado, setNoEncontrado] = useState(false)
  const [lote, setLote] = useState('')
  const [vence, setVence] = useState('')
  const [cajas, setCajas] = useState('')
  const [documento, setDocumento] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [hecho, setHecho] = useState<string | null>(null)

  const activos = db.productos.filter((p) => p.activo)
  const elegirPorCodigo = (texto: string) => {
    const limpio = texto.trim()
    if (/^\d{8,14}$/.test(limpio)) {
      const p = activos.find((x) => x.ean === limpio)
      setProducto(p ?? null)
      setNoEncontrado(!p)
    }
  }

  const loteExistente = producto ? db.lotes.find((l) => l.productoId === producto.id && l.codigo === lote.trim().toUpperCase()) : undefined
  const nCajas = Number(cajas)
  const cajasValidas = Number.isInteger(nCajas) && nCajas > 0
  const fechaDistinta = !!loteExistente && !!vence && loteExistente.fechaVencimiento !== vence
  const porVencer = !!vence && diasRestantes(vence) <= db.configuracion.diasCuarentena
  const listo = producto && lote.trim() && vence && cajasValidas && !fechaDistinta && !porVencer

  const guardar = () => {
    if (!producto) return
    setError(null)
    try {
      api.registrarEntrada({ productoId: producto.id, codigoLote: lote, fechaVencimiento: vence, cajas: nCajas, documento }, usuario.id)
      setHecho(`${nCajas} cajas de ${producto.nombreComercial} · lote ${lote.trim().toUpperCase()} registradas en el kardex.`)
      setLote(''); setVence(''); setCajas(''); setDocumento(''); setProducto(null); setBuscar('')
    } catch (e) {
      setError((e as ApiError).message)
    }
  }

  const paso = !producto ? 1 : !listo ? 2 : 3
  const pasos = ['Producto', 'Lote y cajas', 'Guardar']

  return (
    <>
      <Encabezado titulo="Registrar entrada" descripcion="Solo se reciben productos que ya están en el catálogo." />
      <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
        {pasos.map((p, i) => (
          <Box key={p} sx={{ display: 'flex', alignItems: 'center', gap: 1, fontSize: 13, color: i + 1 <= paso ? c.tx : c.mu }}>
            <Box sx={{ width: 22, height: 22, borderRadius: '50%', display: 'grid', placeItems: 'center', fontSize: 12, fontWeight: 600, bgcolor: i + 1 < paso ? c.pr : i + 1 === paso ? c.prs : c.mub, color: i + 1 < paso ? '#fff' : i + 1 === paso ? c.pr : c.mu }}>{i + 1 < paso ? '✓' : i + 1}</Box>
            {p}
            {i < pasos.length - 1 && <Box sx={{ width: 28, height: 1, bgcolor: c.bd, mx: 0.5 }} />}
          </Box>
        ))}
      </Box>
      {hecho && <Alert severity="success" onClose={() => setHecho(null)}>{hecho}</Alert>}

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1.3fr 1fr' }, gap: 2.5, alignItems: 'start' }}>
        <Box sx={{ display: 'grid', gap: 2.5 }}>
          <Panel titulo="1. Producto" subtitulo="Lee el código de barras de la caja o escribe el nombre">
            <Autocomplete
              options={activos}
              value={producto}
              inputValue={buscar}
              onInputChange={(_, v) => { setBuscar(v); setNoEncontrado(false); elegirPorCodigo(v) }}
              onChange={(_, v) => { setProducto(v); setNoEncontrado(false) }}
              getOptionLabel={(p) => p.nombreComercial}
              filterOptions={(opts, s) => {
                const t = s.inputValue.toLowerCase()
                return opts.filter((p) => p.nombreComercial.toLowerCase().includes(t) || p.ean.includes(t) || p.principios.some((x) => x.nombre.includes(t)))
              }}
              renderOption={(props, p) => (
                <li {...props} key={p.id}>
                  <Box><Typography sx={{ fontSize: 14 }}>{p.nombreComercial}</Typography><Typography sx={{ fontSize: 12, color: c.mu }}>{p.principios.map((x) => `${x.nombre} ${x.concentracion} ${x.unidad}`).join(' · ')} · {p.ean}</Typography></Box>
                </li>
              )}
              renderInput={(params) => <TextField {...params} autoFocus size="small" placeholder="Código de barras o nombre" />}
              noOptionsText="Sin coincidencias"
            />
            {producto && (
              <Box sx={{ mt: 2, display: 'flex', gap: 1.75, p: 2, borderRadius: '8px', bgcolor: c.prs }}>
                <Inicial texto={producto.nombreComercial} size={40} />
                <Box sx={{ flex: 1, display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1 }}>
                  <Box sx={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Typography sx={{ fontWeight: 600 }}>{producto.nombreComercial}</Typography>
                    <Typography sx={{ fontSize: 12.5, color: c.mu }}>{producto.laboratorio}</Typography>
                    <Tag tono="ok">En el catálogo</Tag>
                  </Box>
                  <Dato etiqueta="Principio activo" valor={producto.principios.map((x) => `${x.nombre} ${x.concentracion} ${x.unidad}`).join(' · ')} />
                  <Dato etiqueta="Presentación" valor={`${producto.formaFarmaceutica} · ${producto.presentacion}`} />
                  <Dato etiqueta="Registro INVIMA" valor={producto.registroInvima} />
                  <Dato etiqueta="Código de barras" valor={<Mono>{producto.ean}</Mono>} />
                </Box>
              </Box>
            )}
            {noEncontrado && (
              <Alert severity="warning" sx={{ mt: 2 }} action={usuario.rol !== 'auxiliar' ? <Button component={RouterLink} to="/catalogo/nuevo" size="small">Ir al catálogo</Button> : undefined}>
                <b>Este producto no está en el catálogo.</b> El regente debe crearlo primero; luego podrás registrar su entrada.
              </Alert>
            )}
          </Panel>

          <Panel titulo="2. Lote, vencimiento y cantidad" sx={{ opacity: producto ? 1 : 0.55, pointerEvents: producto ? 'auto' : 'none' }}>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' }, gap: 2 }}>
              <TextField label="Lote" size="small" value={lote} onChange={(e) => setLote(e.target.value.toUpperCase())} slotProps={{ htmlInput: { style: { fontFamily: "'Geist Mono', monospace" } } }} />
              <TextField
                label="Vencimiento" type="date" size="small" value={vence} onChange={(e) => setVence(e.target.value)}
                slotProps={{ inputLabel: { shrink: true } }}
                error={fechaDistinta || porVencer}
                helperText={fechaDistinta ? `El lote ya existe con vencimiento ${fecha(loteExistente!.fechaVencimiento)}` : porVencer ? `Vence en ${db.configuracion.diasCuarentena} días o menos: no se recibe` : vence ? `En ${diasRestantes(vence)} días` : ' '}
              />
              <TextField label="Cajas" size="small" value={cajas} onChange={(e) => setCajas(e.target.value.replace(/\D/g, ''))} error={!!cajas && !cajasValidas} helperText="Número entero mayor que cero" slotProps={{ htmlInput: { inputMode: 'numeric' } }} />
              <TextField label="Documento (opcional)" size="small" placeholder="Factura FV-8812" value={documento} onChange={(e) => setDocumento(e.target.value)} sx={{ gridColumn: { sm: '1 / -1' } }} />
            </Box>
          </Panel>
        </Box>

        <Panel titulo="Resumen">
          {!producto ? <Typography sx={{ color: c.mu, fontSize: 13.5 }}>Elige un producto para empezar.</Typography> : (
            <Box sx={{ display: 'grid', gap: 1.25 }}>
              <Fila etiqueta={`Saldo actual de ${lote.trim() || 'el lote'}`} valor={`${loteExistente?.cantidad ?? 0} cajas`} />
              <Fila etiqueta="Esta entrada" valor={cajasValidas ? `+${nCajas} cajas` : '—'} color={c.ok} />
              <Box sx={{ borderTop: `1px solid ${c.bd2}`, pt: 1.25 }}>
                <Fila etiqueta="Quedará en" valor={cajasValidas ? `${(loteExistente?.cantidad ?? 0) + nCajas} cajas` : '—'} fuerte />
              </Box>
              {loteExistente && !fechaDistinta && vence && <Alert severity="info" sx={{ py: 0 }}>El lote ya existe con la misma fecha: las cajas se suman a ese lote.</Alert>}
              {(fechaDistinta || porVencer) && <Alert severity="error" sx={{ py: 0 }}><b>No se puede guardar.</b> Corrige el dato marcado.</Alert>}
              {error && <Alert severity="error" sx={{ py: 0 }}>{error}</Alert>}
              <Box sx={{ display: 'flex', gap: 1, mt: 1 }}>
                <Button variant="contained" disabled={!listo} onClick={guardar}>Guardar entrada</Button>
                <Button variant="outlined" onClick={() => { setProducto(null); setBuscar(''); setLote(''); setVence(''); setCajas('') }}>Cancelar</Button>
              </Box>
            </Box>
          )}
        </Panel>
      </Box>
    </>
  )
}

function Dato({ etiqueta, valor }: { etiqueta: string; valor: ReactNode }) {
  return (
    <Box>
      <Typography sx={{ fontSize: 12, color: c.mu }}>{etiqueta}</Typography>
      <Typography sx={{ fontSize: 13.5 }}>{valor}</Typography>
    </Box>
  )
}

function Fila({ etiqueta, valor, color, fuerte }: { etiqueta: string; valor: string; color?: string; fuerte?: boolean }) {
  return (
    <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
      <Typography sx={{ color: c.mu, fontSize: 13.5 }}>{etiqueta}</Typography>
      <Typography sx={{ fontWeight: fuerte ? 600 : 500, color }}>{valor}</Typography>
    </Box>
  )
}
