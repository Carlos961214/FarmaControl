import { useNavigate } from 'react-router-dom'
import { Box, Button, ButtonBase, Typography } from '@mui/material'
import PointOfSaleOutlined from '@mui/icons-material/PointOfSaleOutlined'
import Inventory2Outlined from '@mui/icons-material/Inventory2Outlined'
import CheckRounded from '@mui/icons-material/CheckRounded'
import { c } from '../theme'
import { Avatar, Logo, MarcaIcono } from '../components/ui'
import { useAuth, useUsuario } from '../auth/AuthContext'
import * as api from '../api/store'

export default function Modo() {
  const usuario = useUsuario()
  const { salir } = useAuth()
  const nav = useNavigate()
  api.useDb()
  const avisos = api.notificacionesDe(usuario.rol).filter((n) => !n.leidaPor.includes(usuario.id)).length
  const nombre = usuario.nombre.split(' ')[0]

  const opciones = [
    {
      titulo: 'Vender',
      icono: <PointOfSaleOutlined />,
      texto: 'Mostrador a pantalla completa. Escaneas el código de barras, la app asigna el lote por FEFO y cobras la venta.',
      puntos: ['Precio y total al escanear', 'Lote FEFO asignado automáticamente', 'Bloquea productos apagados o sin INVIMA vigente'],
      boton: 'Empezar a vender',
      ruta: '/vender',
    },
    {
      titulo: 'Inventario',
      icono: <Inventory2Outlined />,
      texto: 'Entradas, existencias por lote, kardex y avisos de vencimiento.',
      puntos: ['Registrar mercancía por lote', 'Inventario por lote y kardex', `${avisos} avisos pendientes en la campana`],
      boton: 'Ir al inventario',
      ruta: '/inicio',
    },
  ]

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: c.bg, display: 'flex', flexDirection: 'column' }}>
      <Box sx={{ height: 56, display: 'flex', alignItems: 'center', gap: 1.5, px: 3, bgcolor: '#fff', borderBottom: `1px solid ${c.bd}` }}>
        <MarcaIcono size={28} />
        <Logo />
        <Typography sx={{ color: c.mu, fontSize: 13, display: { xs: 'none', sm: 'block' } }}>· Droguería San Rafael</Typography>
        <Box sx={{ flex: 1 }} />
        <Avatar nombre={usuario.nombre} />
        <Typography sx={{ fontSize: 13, fontWeight: 500, display: { xs: 'none', sm: 'block' } }}>{usuario.nombre}</Typography>
        <Button size="small" onClick={() => { salir(); nav('/ingreso') }}>Salir</Button>
      </Box>
      <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', p: 3, gap: 4 }}>
        <Box sx={{ textAlign: 'center' }}>
          <Typography sx={{ fontSize: 28, fontWeight: 600, letterSpacing: '-0.02em' }}>Hola, {nombre}. ¿Qué vas a hacer?</Typography>
          <Typography sx={{ color: c.mu, mt: 0.5 }}>Puedes cambiar de modo cuando quieras desde la barra superior.</Typography>
        </Box>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 2.5, width: '100%', maxWidth: 860 }}>
          {opciones.map((o, i) => (
            <ButtonBase key={o.titulo} onClick={() => nav(o.ruta)} sx={{ display: 'block', textAlign: 'left', bgcolor: '#fff', border: `1px solid ${i === 0 ? c.pr : c.bd}`, borderRadius: '12px', p: 3.5, boxShadow: i === 0 ? '0 0 0 3px rgba(30,122,98,.12)' : 'none', '&:hover': { borderColor: c.pr } }}>
              <Box sx={{ width: 44, height: 44, borderRadius: '10px', bgcolor: i === 0 ? c.pr : c.prs, color: i === 0 ? '#fff' : c.pr, display: 'grid', placeItems: 'center', mb: 2 }}>{o.icono}</Box>
              <Typography sx={{ fontSize: 20, fontWeight: 600 }}>{o.titulo}</Typography>
              <Typography sx={{ color: c.mu, fontSize: 14, mt: 0.5, mb: 2 }}>{o.texto}</Typography>
              {o.puntos.map((p) => (
                <Box key={p} sx={{ display: 'flex', gap: 1, alignItems: 'center', fontSize: 13.5, mb: 0.75 }}>
                  <CheckRounded sx={{ fontSize: 16, color: c.pr }} />{p}
                </Box>
              ))}
              <Box sx={{ mt: 2.5, display: 'inline-flex', alignItems: 'center', height: 38, px: 2, borderRadius: '6px', fontWeight: 500, fontSize: 13.5, bgcolor: i === 0 ? c.pr : '#fff', color: i === 0 ? '#fff' : c.tx, border: `1px solid ${i === 0 ? c.prh : c.bd}` }}>{o.boton}</Box>
            </ButtonBase>
          ))}
        </Box>
      </Box>
    </Box>
  )
}
