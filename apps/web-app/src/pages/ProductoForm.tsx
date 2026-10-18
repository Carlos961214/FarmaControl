import { useState } from 'react'
import { Link as RouterLink, useNavigate, useParams } from 'react-router-dom'
import { Alert, Box, Button, FormControlLabel, IconButton, MenuItem, Switch, TextField, Typography } from '@mui/material'
import AddRounded from '@mui/icons-material/AddRounded'
import DeleteOutline from '@mui/icons-material/DeleteOutlined'
import { c } from '../theme'
import * as api from '../api/store'
import { ApiError, type FormaFarmaceutica, type MotivoApagado, type PrincipioEnProducto } from '../api/types'
import { Encabezado, Inicial, Panel, Tag } from '../components/ui'
import { cop } from '../utils/formato'

const formas: Record<FormaFarmaceutica, string> = {
  tableta: 'Tableta', capsula: 'Cápsula', jarabe: 'Jarabe', suspension: 'Suspensión', crema: 'Crema', inyectable: 'Inyectable', otra: 'Otra',
}
const unidades = ['mg', 'g', 'mcg', 'ml', 'mg/5 ml', 'UI', '%']

export default function ProductoForm() {
  const { id } = useParams()
  const db = api.useDb()
  const nav = useNavigate()
  const existente = id ? db.productos.find((p) => p.id === id) : undefined

  const [f, setF] = useState(() => ({
    nombreComercial: existente?.nombreComercial ?? '',
    formaFarmaceutica: existente?.formaFarmaceutica ?? ('tableta' as FormaFarmaceutica),
    presentacion: existente?.presentacion ?? '',
    laboratorio: existente?.laboratorio ?? '',
    registroInvima: existente?.registroInvima ?? '',
    ean: existente?.ean ?? '',
    stockMinimo: String(existente?.stockMinimo ?? db.configuracion.stockMinimoDefecto),
    precioVenta: existente ? String(existente.precioVenta) : '',
    invimaVigente: existente?.invimaVigente ?? true,
    aLaVenta: existente?.aLaVenta ?? true,
    motivoApagado: (existente?.motivoApagado ?? 'retiro_laboratorio') as MotivoApagado,
  }))
  const [principios, setPrincipios] = useState<PrincipioEnProducto[]>(existente?.principios ?? [{ nombre: '', concentracion: 0, unidad: 'mg' }])
  const [error, setError] = useState<string | null>(null)

  if (id && !existente) return <Alert severity="error">El producto no existe. <RouterLink to="/catalogo">Volver al catálogo</RouterLink></Alert>

  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }))
  const eanDuplicado = f.ean.length >= 8 && db.productos.some((p) => p.ean === f.ean && p.id !== id)
  const principiosOk = principios.length > 0 && principios.every((p) => p.nombre.trim() && p.concentracion > 0)

  const guardar = () => {
    setError(null)
    const datos = {
      nombreComercial: f.nombreComercial.trim(),
      formaFarmaceutica: f.formaFarmaceutica,
      presentacion: f.presentacion.trim(),
      laboratorio: f.laboratorio.trim(),
      registroInvima: f.registroInvima.trim(),
      invimaVigente: f.invimaVigente,
      ean: f.ean,
      stockMinimo: Number(f.stockMinimo || 0),
      precioVenta: Number(f.precioVenta || 0),
      aLaVenta: f.aLaVenta,
      motivoApagado: f.aLaVenta ? null : f.motivoApagado,
      imagenUrl: null,
      principios: principios.map((p) => ({ ...p, nombre: p.nombre.trim().toLowerCase() })),
    }
    try {
      if (existente) api.editarProducto(existente.id, datos)
      else api.crearProducto(datos)
      nav('/catalogo')
    } catch (e) {
      setError((e as ApiError).message)
    }
  }

  const tieneMovimientos = existente && db.lotes.some((l) => l.productoId === existente.id)

  return (
    <>
      <Encabezado
        titulo={existente ? `Editar ${existente.nombreComercial}` : 'Nuevo producto'}
        descripcion="Los campos con datos del registro INVIMA deben coincidir con la caja."
      />
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1.5fr 1fr' }, gap: 2.5, alignItems: 'start' }}>
        <Box sx={{ display: 'grid', gap: 2.5 }}>
          <Panel titulo="Datos del producto">
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2 }}>
              <TextField size="small" label="Nombre comercial" value={f.nombreComercial} onChange={(e) => set('nombreComercial', e.target.value)} />
              <TextField size="small" select label="Forma farmacéutica" value={f.formaFarmaceutica} onChange={(e) => set('formaFarmaceutica', e.target.value as FormaFarmaceutica)}>
                {Object.entries(formas).map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}
              </TextField>
              <TextField size="small" label="Presentación" placeholder="caja x30" value={f.presentacion} onChange={(e) => set('presentacion', e.target.value)} />
              <TextField size="small" label="Laboratorio" value={f.laboratorio} onChange={(e) => set('laboratorio', e.target.value)} />
              <TextField size="small" label="Registro sanitario INVIMA" placeholder="2020M-0045678" value={f.registroInvima} onChange={(e) => set('registroInvima', e.target.value.toUpperCase())} />
              <TextField
                size="small" label="Código de barras de la caja (EAN)" value={f.ean} onChange={(e) => set('ean', e.target.value.replace(/\D/g, '').slice(0, 14))}
                error={eanDuplicado || (!!f.ean && f.ean.length < 8)}
                helperText={eanDuplicado ? 'Ya existe un producto con este código' : 'Escanéalo con el lector o escríbelo (8 a 14 dígitos)'}
                slotProps={{ htmlInput: { inputMode: 'numeric', style: { fontFamily: "'Geist Mono', monospace" } } }}
              />
              <TextField size="small" label="Stock mínimo (cajas disponibles)" helperText="Debajo de este número llega un aviso para pedir" value={f.stockMinimo} onChange={(e) => set('stockMinimo', e.target.value.replace(/\D/g, ''))} />
              <TextField size="small" label="Precio de venta por caja" helperText="IVA incluido. Es el precio que sale al vender." value={f.precioVenta} onChange={(e) => set('precioVenta', e.target.value.replace(/\D/g, ''))} />
            </Box>
          </Panel>

          <Panel titulo="Principios activos" subtitulo="Al menos uno, cada uno con su concentración">
            <Box sx={{ display: 'grid', gap: 1.5 }}>
              {principios.map((p, i) => (
                <Box key={i} sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', sm: '2fr 1fr 1fr auto' }, gap: 1.5, alignItems: 'center' }}>
                  <TextField size="small" label="Principio activo" value={p.nombre} onChange={(e) => setPrincipios((ps) => ps.map((x, j) => (j === i ? { ...x, nombre: e.target.value } : x)))} sx={{ gridColumn: { xs: '1 / -1', sm: 'auto' } }} />
                  <TextField size="small" label="Concentración" value={p.concentracion || ''} onChange={(e) => setPrincipios((ps) => ps.map((x, j) => (j === i ? { ...x, concentracion: Number(e.target.value.replace(',', '.')) || 0 } : x)))} />
                  <TextField size="small" select label="Unidad" value={p.unidad} onChange={(e) => setPrincipios((ps) => ps.map((x, j) => (j === i ? { ...x, unidad: e.target.value } : x)))}>
                    {unidades.map((u) => <MenuItem key={u} value={u}>{u}</MenuItem>)}
                  </TextField>
                  <IconButton aria-label="Quitar principio activo" onClick={() => setPrincipios((ps) => ps.filter((_, j) => j !== i))} disabled={principios.length === 1}><DeleteOutline fontSize="small" /></IconButton>
                </Box>
              ))}
              {!principiosOk && <Typography sx={{ fontSize: 12.5, color: c.wa }}>Agrega al menos un principio activo con su concentración para poder guardar.</Typography>}
              <Box><Button startIcon={<AddRounded />} onClick={() => setPrincipios((ps) => [...ps, { nombre: '', concentracion: 0, unidad: 'mg' }])}>Agregar principio activo</Button></Box>
            </Box>
          </Panel>
        </Box>

        <Box sx={{ display: 'grid', gap: 2.5 }}>
          <Panel titulo="Estado para la venta" subtitulo="Si alguno está apagado, el producto no se puede vender.">
            <FormControlLabel control={<Switch checked={f.invimaVigente} onChange={(e) => set('invimaVigente', e.target.checked)} />} label={<Box><Typography sx={{ fontWeight: 500, fontSize: 14 }}>Registro INVIMA vigente</Typography><Typography sx={{ fontSize: 12.5, color: c.mu }}>{f.invimaVigente ? 'Vigente' : 'No vigente: no se puede vender'}</Typography></Box>} sx={{ alignItems: 'flex-start', mb: 2, '& .MuiSwitch-root': { mt: -0.5 } }} />
            <FormControlLabel control={<Switch checked={f.aLaVenta} onChange={(e) => set('aLaVenta', e.target.checked)} />} label={<Box><Typography sx={{ fontWeight: 500, fontSize: 14 }}>Producto encendido para la venta</Typography><Typography sx={{ fontSize: 12.5, color: c.mu }}>Apágalo por retiro del laboratorio, alerta sanitaria o revisión de calidad.</Typography></Box>} sx={{ alignItems: 'flex-start', '& .MuiSwitch-root': { mt: -0.5 } }} />
            {!f.aLaVenta && (
              <TextField select size="small" fullWidth label="Motivo del apagado" value={f.motivoApagado} onChange={(e) => set('motivoApagado', e.target.value as MotivoApagado)} helperText="Se muestra al vender: «Producto apagado: no vender»." sx={{ mt: 2 }}>
                {Object.entries(api.MOTIVOS_APAGADO).map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}
              </TextField>
            )}
          </Panel>

          <Panel titulo="Así se verá en el catálogo">
            <Box sx={{ display: 'flex', gap: 1.5 }}>
              <Inicial texto={f.nombreComercial || 'P'} size={40} />
              <Box>
                <Typography sx={{ fontWeight: 600 }}>{f.nombreComercial || 'Nombre comercial'}</Typography>
                <Typography sx={{ fontSize: 12.5, color: c.mu }}>{formas[f.formaFarmaceutica]} · {f.presentacion || 'presentación'} · {f.precioVenta ? cop(Number(f.precioVenta)) : '$0'}</Typography>
                <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap', mt: 0.75 }}>
                  {principios.filter((p) => p.nombre).map((p, i) => <Tag key={i}>{p.nombre.toLowerCase()} {String(p.concentracion).replace('.', ',')} {p.unidad}</Tag>)}
                </Box>
              </Box>
            </Box>
            <Typography sx={{ fontSize: 12.5, color: c.mu, mt: 1.5 }}>
              Aparecerá al buscar cualquiera de sus principios activos.{!existente && ' Empieza con 0 cajas hasta su primera entrada.'}
            </Typography>
          </Panel>

          {error && <Alert severity="error">{error}</Alert>}
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            <Button variant="contained" size="large" onClick={guardar} disabled={!principiosOk || eanDuplicado}>Guardar producto</Button>
            <Button variant="outlined" size="large" component={RouterLink} to="/catalogo">Cancelar</Button>
            {existente && existente.activo && (
              <Button color="error" size="large" onClick={() => { api.editarProducto(existente.id, { activo: false }); nav('/catalogo') }}>
                {tieneMovimientos ? 'Desactivar' : 'Desactivar producto'}
              </Button>
            )}
            {existente && !existente.activo && <Button size="large" onClick={() => api.editarProducto(existente.id, { activo: true })}>Reactivar</Button>}
          </Box>
        </Box>
      </Box>
    </>
  )
}
