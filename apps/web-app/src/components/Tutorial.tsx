// Tutorial de primer ingreso: explica cómo funciona cada sección según el rol de quien entra.
// Se abre solo la primera vez que alguien ingresa en un equipo y siempre se puede volver a abrir
// desde el menú del usuario o con el botón «?» de Vender (evento `farmacontrol:tutorial`).
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Box, Button, Dialog, IconButton, LinearProgress, Stack, Typography } from '@mui/material'
import CloseRounded from '@mui/icons-material/CloseRounded'
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded'
import WavingHandOutlined from '@mui/icons-material/WavingHandOutlined'
import TouchAppOutlined from '@mui/icons-material/TouchAppOutlined'
import CloudOffOutlined from '@mui/icons-material/CloudOffOutlined'
import CheckCircleOutlined from '@mui/icons-material/CheckCircleOutlined'
import { useAuth, nombreRol } from '../auth/AuthContext'
import type { Rol } from '../api/types'
import { itemsNav } from '../layout/nav'
import { useMovil } from '../utils/useMovil'
import { EVENTO_TUTORIAL, guiaVista, marcarVista } from './guiaEstado'

interface Paso {
  id: string
  icono: ReactNode
  titulo: string
  /** Una frase: para qué sirve. */
  para: string
  /** Cómo se usa, en orden. */
  como: string[]
  consejo?: string
  /** Sección a la que lleva el botón «Ir a…». */
  ruta?: string
  roles?: Rol[]
}

const icono = (ruta: string) => itemsNav.find((i) => i.ruta === ruta)?.icono

const SECCIONES: Paso[] = [
  {
    id: 'vender',
    ruta: '/vender',
    roles: ['auxiliar', 'administrador'],
    icono: icono('/vender'),
    titulo: 'Vender',
    para: 'El mostrador: escaneas, cobras y entregas rápido.',
    como: [
      'Escanea el código de barras de la caja con la cámara, o escribe el nombre del producto para buscarlo. En computador, F2 busca y F9 cobra.',
      'La app elige sola el lote que vence primero (FEFO). Si el producto está apagado, sin INVIMA vigente o en cuarentena, no te deja venderlo.',
      'Toca «Ir a pagar», elige efectivo, tarjeta o transferencia. En efectivo escribes lo que recibes y ves el cambio.',
      'Si el medicamento exige fórmula médica, la app pide los datos antes de cobrar.',
      'Al cobrar puedes imprimir el comprobante y la etiqueta de dispensación.',
    ],
    consejo: 'Desliza un producto hacia el lado para quitarlo del carrito. Si no encuentras la caja en el estante, toca «Reportar faltante» y el regente se entera.',
  },
  {
    id: 'entrada',
    ruta: '/entrada',
    roles: ['auxiliar', 'administrador'],
    icono: icono('/entrada'),
    titulo: 'Registrar entrada',
    para: 'Recibir mercancía y dejar cada lote en el inventario.',
    como: [
      'Paso 1: elige el producto, escaneando la caja o buscándolo.',
      'Paso 2: anota el lote y la fecha de vencimiento. Puedes leerlos con la cámara, dictarlos o escribirlos.',
      'Paso 3: indica cuántas cajas llegaron y revisa el resumen.',
      'Al confirmar, las cajas quedan disponibles para vender y el movimiento se guarda en el historial.',
    ],
    consejo: 'El progreso queda fijo arriba: siempre sabes en qué paso vas y puedes volver atrás sin perder lo escrito.',
  },
  {
    id: 'inventario',
    ruta: '/inventario',
    icono: icono('/inventario'),
    titulo: 'Inventario',
    para: 'Cuántas cajas hay de cada producto y de qué lote.',
    como: [
      'Busca un producto y abre su detalle para ver los lotes, las cajas y las fechas de vencimiento.',
      'Los colores indican si un lote está vigente, en aviso de vencimiento, en cuarentena o vencido.',
      'Cada lote muestra su historial (kardex): quién lo movió, cuándo y por qué.',
    ],
    consejo: 'Nada se edita ni se borra. Si hay un error, el regente lo corrige con un ajuste y queda registrado.',
  },
  {
    id: 'historial',
    ruta: '/historial',
    icono: icono('/historial'),
    titulo: 'Historial',
    para: 'Todo lo que pasó: ventas, entradas, ajustes y devoluciones.',
    como: [
      'Filtra por producto, por persona, por tipo de movimiento o por fechas.',
      'Cada fila dice quién lo hizo, en qué lote y con qué documento.',
      'Sirve para responder rápido «¿qué pasó con este lote?» cuando hay una revisión.',
    ],
  },
  {
    id: 'cuarentena',
    ruta: '/cuarentena',
    roles: ['regente', 'administrador'],
    icono: icono('/cuarentena'),
    titulo: 'Cuarentena',
    para: 'Los lotes próximos a vencer se apartan solos de la venta.',
    como: [
      'Cuando a un lote le quedan pocos días, pasa a cuarentena y ya no se puede vender.',
      'Aquí decides qué hacer con las cajas: devolverlas al proveedor o llevarlas a bodega.',
      'Sigues cuatro pasos: lote, destino, cajas y revisión. Queda el soporte para la trazabilidad.',
    ],
  },
  {
    id: 'ajustes',
    ruta: '/ajustes',
    roles: ['regente', 'administrador'],
    icono: icono('/ajustes'),
    titulo: 'Ajustes y conteo',
    para: 'Corregir el inventario cuando lo físico no coincide.',
    como: [
      'Elige el lote, cuenta las cajas que hay en el estante e indica el motivo.',
      'La app calcula la diferencia y la deja registrada con tu nombre.',
      'Aquí también llegan los faltantes que reportan los auxiliares desde Vender.',
    ],
  },
  {
    id: 'reportes',
    ruta: '/reportes',
    roles: ['regente', 'administrador'],
    icono: icono('/reportes'),
    titulo: 'Reportes',
    para: 'Cómo van las ventas y qué hay que vigilar.',
    como: [
      'Mira las ventas de hoy y de los últimos 7 o 30 días, y qué se vende más.',
      'Descarga las ventas o los lotes por vencer en Excel, o los lotes por vencer en PDF.',
    ],
  },
  {
    id: 'control',
    ruta: '/control-especial',
    roles: ['regente', 'administrador'],
    icono: icono('/control-especial'),
    titulo: 'Control especial',
    para: 'El libro oficial de los medicamentos de control especial.',
    como: [
      'Las entradas y las ventas con fórmula se anotan solas en el libro.',
      'Marca un producto como de control especial en el catálogo para que aparezca aquí.',
      'También se arma el informe mensual de movimientos.',
    ],
  },
  {
    id: 'ambiente',
    ruta: '/ambiente',
    icono: icono('/ambiente'),
    titulo: 'Temperatura y humedad',
    para: 'El registro de las lecturas de cada zona, como la nevera.',
    como: [
      'Elige la zona, el día y el horario (mañana o tarde).',
      'Anota la temperatura y la humedad y revisa antes de guardar.',
      'Si la jornada de ese día ya se tomó, aparece bloqueada para no repetirla.',
      'El calendario muestra qué días están completos y cuáles faltan.',
    ],
    consejo: 'Si una lectura sale fuera de rango, la app avisa al regente para que se tome una acción.',
  },
  {
    id: 'catalogo',
    ruta: '/catalogo',
    roles: ['regente', 'administrador'],
    icono: icono('/catalogo'),
    titulo: 'Catálogo',
    para: 'Los productos que se venden y sus datos.',
    como: [
      'Para crear un producto sigues cinco pasos. Puedes tomar fotos de la caja y la app lee los datos por ti.',
      'Define el precio, el stock mínimo y si necesita fórmula o es de control especial.',
      'Puedes apagar un producto (por ejemplo, sin INVIMA vigente) y deja de aparecer para vender.',
    ],
  },
  {
    id: 'usuarios',
    ruta: '/usuarios',
    roles: ['administrador'],
    icono: icono('/usuarios'),
    titulo: 'Usuarios y ajustes',
    para: 'Quién usa la app y con qué permisos.',
    como: [
      'Crea a las personas del equipo y asígnales un rol: auxiliar o regente. Deben cambiar la contraseña al ingresar.',
      'Un usuario con movimientos no se borra: se desactiva y deja de poder ingresar.',
      'En «Vencimientos y avisos» defines con cuántos días de anticipación se avisa y se aparta un lote.',
    ],
  },
]

export default function Tutorial() {
  const { usuario } = useAuth()
  const nav = useNavigate()
  const { pathname } = useLocation()
  const movil = useMovil()
  const [abierto, setAbierto] = useState(false)
  const [i, setI] = useState(0)
  const rol = usuario?.rol

  // Primera vez en este equipo: se abre sola, salvo en las pantallas públicas
  useEffect(() => {
    if (!usuario || ['/ingreso', '/terminos', '/privacidad'].includes(pathname)) return
    if (!guiaVista(usuario.id)) setAbierto(true)
  }, [usuario, pathname])

  useEffect(() => {
    const abrir = () => { setI(0); setAbierto(true) }
    window.addEventListener(EVENTO_TUTORIAL, abrir)
    return () => window.removeEventListener(EVENTO_TUTORIAL, abrir)
  }, [])

  const secciones = useMemo(() => SECCIONES.filter((s) => !s.roles || (rol && s.roles.includes(rol))), [rol])

  const pasos: Paso[] = useMemo(() => {
    if (!usuario || !rol) return []
    const nombre = usuario.nombre.split(' ')[0]
    return [
      {
        id: 'bienvenida',
        icono: <WavingHandOutlined fontSize="large" />,
        titulo: `Hola, ${nombre}`,
        para: `Entraste como ${nombreRol[rol].toLowerCase()}. En unos minutos verás cómo funciona cada parte de FarmaControl.`,
        como: [
          'La app lleva el inventario por lote, vende primero lo que vence antes y deja registro de todo.',
          'Verás solo lo que le corresponde a tu rol.',
          'Puedes saltar el tutorial y volver a verlo cuando quieras desde el menú de tu usuario.',
        ],
      },
      {
        id: 'moverse',
        icono: <TouchAppOutlined fontSize="large" />,
        titulo: 'Cómo moverte',
        para: 'Las secciones están abajo en el celular y a la izquierda en el computador.',
        como: [
          'En el celular, la barra de abajo tiene lo más usado; el resto está en «Más».',
          'La campana avisa de lotes por vencer, stock bajo y pendientes. Cada rol ve sus propios avisos.',
          'El buscador de arriba encuentra productos, principios activos y lotes (Ctrl + K en computador).',
          'Para actualizar los datos, jala la pantalla hacia abajo.',
        ],
      },
      ...secciones,
      {
        id: 'sin-internet',
        icono: <CloudOffOutlined fontSize="large" />,
        titulo: 'Si se va el internet',
        para: 'Puedes seguir trabajando; nada se pierde.',
        como: [
          'Las ventas y las entradas se guardan en el teléfono y se envían solas cuando vuelve la señal.',
          'Arriba verás cuántas cosas están esperando para enviarse.',
          'Si algo no se pudo registrar, la app te dice qué pasó y qué hacer.',
        ],
        consejo: 'Para tenerla como una app, instálala desde el menú del navegador: «Agregar a la pantalla de inicio».',
      },
      {
        id: 'listo',
        icono: <CheckCircleOutlined fontSize="large" />,
        titulo: 'Todo listo',
        para: 'Ya conoces lo principal.',
        como: [
          'Este tutorial siempre está en el menú de tu usuario, en «Ver guía de uso».',
          'En Vender también hay un botón «?» arriba.',
        ],
      },
    ]
  }, [usuario, rol, secciones])

  const terminar = useCallback(() => {
    if (usuario) marcarVista(usuario.id)
    setAbierto(false)
    setI(0)
  }, [usuario])

  if (!usuario || !pasos.length) return null
  const total = pasos.length
  const paso = pasos[Math.min(i, total - 1)]
  const ultimo = i >= total - 1
  const esBienvenida = paso.id === 'bienvenida'

  const ir = (ruta: string) => { terminar(); nav(ruta) }

  return (
    <Dialog open={abierto} onClose={terminar} fullScreen={movil} fullWidth maxWidth="sm" aria-labelledby="tut-titulo" sx={{ zIndex: 2100 }} slotProps={{ paper: { sx: { borderRadius: movil ? 0 : 3 } } }}>
      <Box sx={{ display: 'flex', flexDirection: 'column', height: movil ? '100%' : 'min(640px, 88vh)' }}>
        <Box sx={{ px: 2, pt: 'max(10px, env(safe-area-inset-top))', pb: 1 }}>
          <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>Paso {i + 1} de {total}</Typography>
            <IconButton aria-label="Cerrar tutorial" onClick={terminar} size="small" sx={{ minWidth: 40, minHeight: 40 }}><CloseRounded /></IconButton>
          </Stack>
          <LinearProgress variant="determinate" value={((i + 1) / total) * 100} sx={{ height: 5, borderRadius: 3, mt: 0.5 }} />
        </Box>

        <Box sx={{ flex: 1, overflowY: 'auto', px: 3, py: 2 }}>
          <Box sx={{ width: 64, height: 64, borderRadius: '50%', bgcolor: 'var(--prs)', color: 'primary.main', display: 'grid', placeItems: 'center', mb: 2, '& svg': { fontSize: 30 } }}>{paso.icono}</Box>
          <Typography id="tut-titulo" component="h2" sx={{ fontFamily: 'var(--serif)', fontWeight: 500, fontSize: 28, lineHeight: 1.2, mb: 1 }}>{paso.titulo}</Typography>
          <Typography color="text.secondary" sx={{ lineHeight: 1.55, mb: 2.5 }}>{paso.para}</Typography>

          {!esBienvenida && paso.id !== 'listo' && <Typography variant="overline" color="text.secondary" sx={{ fontWeight: 700, letterSpacing: '.06em' }}>{paso.id === 'moverse' ? 'Lo básico' : 'Cómo se hace'}</Typography>}
          <Stack component="ol" sx={{ gap: 1.5, m: 0, p: 0, listStyle: 'none', mt: 0.5 }}>
            {paso.como.map((t, n) => (
              <Stack component="li" key={n} direction="row" sx={{ gap: 1.5, alignItems: 'flex-start' }}>
                <Box aria-hidden="true" sx={{ flex: 'none', width: 24, height: 24, borderRadius: '50%', bgcolor: 'primary.main', color: 'primary.contrastText', fontSize: 12.5, fontWeight: 700, display: 'grid', placeItems: 'center', mt: '1px' }}>{n + 1}</Box>
                <Typography sx={{ lineHeight: 1.5 }}>{t}</Typography>
              </Stack>
            ))}
          </Stack>

          {paso.consejo && (
            <Box sx={{ mt: 2.5, p: 1.75, borderRadius: 2, bgcolor: 'action.hover' }}>
              <Typography sx={{ fontSize: 14, lineHeight: 1.5 }}><b>Consejo: </b>{paso.consejo}</Typography>
            </Box>
          )}

          {paso.id === 'moverse' && (
            <Box sx={{ mt: 2.5 }}>
              <Typography variant="overline" color="text.secondary" sx={{ fontWeight: 700, letterSpacing: '.06em' }}>Tus secciones</Typography>
              <Stack sx={{ mt: 0.5 }}>
                {secciones.map((s) => (
                  <Button key={s.id} color="inherit" onClick={() => setI(pasos.findIndex((p) => p.id === s.id))} startIcon={s.icono} sx={{ justifyContent: 'flex-start', minHeight: 44, textTransform: 'none', fontWeight: 500, '& .MuiButton-startIcon': { color: 'primary.main' } }}>{s.titulo}</Button>
                ))}
              </Stack>
            </Box>
          )}

          {paso.ruta && (
            <Button variant="outlined" endIcon={<ArrowForwardRounded />} onClick={() => ir(paso.ruta!)} sx={{ mt: 2.5, minHeight: 44 }}>Ir a {paso.titulo.toLowerCase()}</Button>
          )}
        </Box>

        <Stack direction="row" sx={{ px: 2.5, pt: 1.5, pb: 'max(16px, env(safe-area-inset-bottom))', gap: 1, borderTop: 1, borderColor: 'divider', justifyContent: 'space-between', alignItems: 'center' }}>
          {i === 0 ? <Button color="inherit" onClick={terminar} sx={{ color: 'text.secondary', minHeight: 44 }}>Saltar</Button> : <Button color="inherit" onClick={() => setI(i - 1)} sx={{ minHeight: 44 }}>Atrás</Button>}
          <Button variant="contained" onClick={() => (ultimo ? terminar() : setI(i + 1))} sx={{ minWidth: 132, minHeight: 48 }}>{ultimo ? 'Empezar' : i === 0 ? 'Comenzar' : 'Siguiente'}</Button>
        </Stack>
      </Box>
    </Dialog>
  )
}
