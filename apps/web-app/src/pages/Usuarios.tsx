import { useState, type ChangeEvent } from 'react'
import { Alert, Box, Button, MenuItem, Snackbar, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from '@mui/material'
import { c } from '../theme'
import { useUsuario } from '../auth/AuthContext'
import * as api from '../api/store'
import { ApiError, type Rol } from '../api/types'
import { Avatar, Encabezado, Mono, Panel, Tag } from '../components/ui'
import { fechaHora } from '../utils/formato'

const rolTexto: Record<Rol, string> = { auxiliar: 'Auxiliar', regente: 'Regente', administrador: 'Administrador' }

export default function Usuarios() {
  const yo = useUsuario()
  const db = api.useDb()
  const [nuevo, setNuevo] = useState({ nombre: '', usuario: '', rol: 'auxiliar' as Rol, passwordTemporal: '' })
  const [error, setError] = useState<string | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [cfg, setCfg] = useState(() => ({ ...db.configuracion }))
  const [errorCfg, setErrorCfg] = useState<string | null>(null)

  const activos = db.usuarios.filter((u) => u.activo).length
  const duplicado = db.usuarios.some((u) => u.usuario === nuevo.usuario.trim().toLowerCase())

  const crear = () => {
    setError(null)
    try {
      api.crearUsuario(nuevo)
      setMsg(`Usuario ${nuevo.usuario} creado. Deberá cambiar la contraseña al ingresar.`)
      setNuevo({ nombre: '', usuario: '', rol: 'auxiliar', passwordTemporal: '' })
    } catch (e) {
      setError((e as ApiError).message)
    }
  }

  const guardarCfg = () => {
    setErrorCfg(null)
    try {
      api.guardarConfiguracion(cfg)
      setMsg('Cambios guardados. Las alertas se recalculan con los nuevos valores.')
    } catch (e) {
      setErrorCfg((e as ApiError).message)
    }
  }

  const numero = (k: keyof typeof cfg) => (e: ChangeEvent<HTMLInputElement>) => setCfg((x) => ({ ...x, [k]: Number(e.target.value.replace(/\D/g, '')) }))

  return (
    <>
      <Encabezado titulo="Usuarios y ajustes" descripcion="Solo el administrador ve esta sección. Un usuario con movimientos se desactiva, nunca se borra." />
      <Panel titulo="Equipo" subtitulo={`${activos} activos · ${db.usuarios.length - activos} desactivado${db.usuarios.length - activos === 1 ? '' : 's'}`} sinPadding>
        <Box sx={{ overflowX: 'auto' }}>
          <Table>
            <TableHead><TableRow><TableCell>Persona</TableCell><TableCell>Rol</TableCell><TableCell>Estado</TableCell><TableCell>Último ingreso</TableCell><TableCell /></TableRow></TableHead>
            <TableBody>
              {db.usuarios.map((u) => (
                <TableRow key={u.id} sx={{ opacity: u.activo ? 1 : 0.6 }}>
                  <TableCell>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
                      <Avatar nombre={u.nombre} />
                      <Box><Typography sx={{ fontWeight: 500 }}>{u.nombre}</Typography><Mono sx={{ color: c.mu }}>{u.usuario}</Mono></Box>
                    </Box>
                  </TableCell>
                  <TableCell>{rolTexto[u.rol]}</TableCell>
                  <TableCell>{u.activo ? <Tag tono="ok">Activo</Tag> : <Tag>Desactivado</Tag>}{u.debeCambiarPassword && u.activo && <Box component="span" sx={{ ml: 0.5 }}><Tag tono="wa">Contraseña temporal</Tag></Box>}</TableCell>
                  <TableCell>{u.ultimoIngreso ? fechaHora(u.ultimoIngreso) : 'Nunca'}</TableCell>
                  <TableCell align="right">
                    {u.id !== yo.id && u.rol !== 'administrador' && (
                      <Button size="small" variant="outlined" onClick={() => { try { api.cambiarActivo(u.id, !u.activo); setMsg(`${u.nombre} ${u.activo ? 'desactivado' : 'activado'}.`) } catch (e) { setMsg((e as ApiError).message) } }}>
                        {u.activo ? 'Desactivar' : 'Activar'}
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
      </Panel>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' }, gap: 2.5, alignItems: 'start' }}>
        <Panel titulo="Crear usuario">
          <Box sx={{ display: 'grid', gap: 2 }}>
            <TextField size="small" label="Nombre completo" value={nuevo.nombre} onChange={(e) => setNuevo({ ...nuevo, nombre: e.target.value })} />
            <TextField size="small" label="Usuario" value={nuevo.usuario} onChange={(e) => setNuevo({ ...nuevo, usuario: e.target.value.toLowerCase().replace(/\s/g, '') })} error={duplicado} helperText={duplicado ? 'Ese usuario ya existe' : 'No se puede repetir'} />
            <TextField select size="small" label="Rol" value={nuevo.rol} onChange={(e) => setNuevo({ ...nuevo, rol: e.target.value as Rol })} helperText="Hay un solo administrador">
              <MenuItem value="auxiliar">Auxiliar</MenuItem>
              <MenuItem value="regente">Regente</MenuItem>
            </TextField>
            <TextField size="small" label="Contraseña temporal" type="password" value={nuevo.passwordTemporal} onChange={(e) => setNuevo({ ...nuevo, passwordTemporal: e.target.value })} helperText="Mínimo 8 caracteres. Se cambia en el primer ingreso." />
            {error && <Alert severity="error" sx={{ py: 0 }}>{error}</Alert>}
            <Box><Button variant="contained" onClick={crear} disabled={!nuevo.nombre || !nuevo.usuario || duplicado || nuevo.passwordTemporal.length < 8}>Crear usuario</Button></Box>
          </Box>
        </Panel>

        <Panel titulo="Vencimientos y avisos" subtitulo="Al cambiar un valor, las alertas se recalculan">
          <Box sx={{ display: 'grid', gap: 2 }}>
            <TextField size="small" label="Aviso de vencimiento (días)" value={cfg.diasAvisoVencimiento} onChange={numero('diasAvisoVencimiento')} />
            <TextField size="small" label="Cuarentena (días) · fija por la regla del INVIMA" value={30} disabled />
            <TextField size="small" label="Plazo para separar un lote en cuarentena (días)" value={cfg.diasPlazoSeparacion} onChange={numero('diasPlazoSeparacion')} />
            <TextField size="small" label="Avisar al administrador si no se ha devuelto y faltan (días)" value={cfg.diasEscalarAdmin} onChange={numero('diasEscalarAdmin')} />
            <TextField size="small" label="Stock mínimo por defecto (cajas)" value={cfg.stockMinimoDefecto} onChange={numero('stockMinimoDefecto')} />
            {errorCfg && <Alert severity="error" sx={{ py: 0 }}>{errorCfg}</Alert>}
            <Box><Button variant="contained" onClick={guardarCfg}>Guardar cambios</Button></Box>
          </Box>
        </Panel>
      </Box>
      <Snackbar open={!!msg} autoHideDuration={3500} onClose={() => setMsg(null)} message={msg} />
    </>
  )
}
