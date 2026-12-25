// Inicio del celular: las secciones apiladas en franjas. Las que agrupan varias pantallas (Inventario,
// Normativa) abren sus propias franjas; la abierta vive en la dirección (?s=), así «atrás» vuelve al inicio.
import { cloneElement, useLayoutEffect, useRef, type ReactElement } from 'react'
import { useNavigate } from 'react-router-dom'
import { itemsNav } from '../layout/nav'
import type { Rol } from '../api/types'
import { CabeceraSeccion, useSeccion } from './Secciones'
import { IcChevronDerecha } from './iconos'
import { entrar, mostrar, salir } from './franjasAnim'

interface Franja { id: string; titulo: string; detalle: string; rutas: string[]; aviso?: number }

/** Del más oscuro al más claro; con menos secciones se reparten para conservar el degradado. */
const tonos = ['#22393D', '#2E4A4F', '#3B6A70', '#35777E', '#6DB8BC', '#85CED1', '#DCEFF0']
const claros = new Set(['#6DB8BC', '#85CED1', '#DCEFF0'])

export default function FranjasInicio({ rol, cuarentena, faltantes, pendientes, verPendientes }: { rol: Rol; cuarentena: number; faltantes: number; pendientes: number; verPendientes: () => void }) {
  const sec = useSeccion()
  const nav = useNavigate()
  const permitido = (ruta: string) => itemsNav.find((i) => i.ruta === ruta && i.roles.includes(rol) && !i.proximamente)
  const veCuarentena = !!permitido('/cuarentena')
  const veAjustes = !!permitido('/ajustes')

  const principales: Franja[] = [
    { id: 'vender', titulo: 'Vender', detalle: 'Escanear y cobrar', rutas: ['/vender'] },
    { id: 'entrada', titulo: 'Registrar entrada', detalle: 'Recibir mercancía', rutas: ['/entrada'] },
    { id: 'inventario', titulo: 'Inventario', detalle: veAjustes ? 'Existencias, conteos y ajustes' : 'Existencias y conteos', rutas: ['/inventario', '/conteos', '/ajustes', '/cuarentena', '/historial'], aviso: (veCuarentena ? cuarentena : 0) + (veAjustes ? faltantes : 0) },
    { id: 'normativa', titulo: 'Normativa', detalle: permitido('/control-especial') ? 'Temperatura y control especial' : 'Temperatura y humedad', rutas: ['/ambiente', '/control-especial'] },
    { id: 'reportes', titulo: 'Reportes', detalle: 'Ventas y vencimientos', rutas: ['/reportes'] },
    { id: 'catalogo', titulo: 'Catálogo', detalle: 'Productos de la farmacia', rutas: ['/catalogo'] },
    { id: 'usuarios', titulo: 'Usuarios y ajustes', detalle: 'Equipo y avisos', rutas: ['/usuarios'] },
  ]
  const hijas: Record<string, Franja> = {
    '/inventario': { id: '/inventario', titulo: 'Ver inventario', detalle: 'Existencias por lote', rutas: ['/inventario'] },
    '/conteos': { id: '/conteos', titulo: 'Conteos', detalle: 'Por rotación y general', rutas: ['/conteos'] },
    '/ajustes': { id: '/ajustes', titulo: 'Ajustes y conteo', detalle: 'Corregir cantidades', rutas: ['/ajustes'], aviso: faltantes },
    '/cuarentena': { id: '/cuarentena', titulo: 'Cuarentena', detalle: 'Lotes separados y devoluciones', rutas: ['/cuarentena'], aviso: cuarentena },
    '/historial': { id: '/historial', titulo: 'Historial', detalle: 'Entradas y salidas', rutas: ['/historial'] },
    '/ambiente': { id: '/ambiente', titulo: 'Temperatura y humedad', detalle: 'Registro diario', rutas: ['/ambiente'] },
    '/control-especial': { id: '/control-especial', titulo: 'Control especial', detalle: 'Libro de medicamentos', rutas: ['/control-especial'] },
  }

  const visibles = principales.filter((f) => f.rutas.some(permitido))
  const grupo = visibles.find((f) => f.id === sec.actual && f.rutas.length > 1)
  const lista = grupo ? grupo.rutas.filter(permitido).map((r) => hijas[r]) : visibles

  const vista = grupo?.id ?? 'inicio'
  const pila = useRef<HTMLElement>(null)
  useLayoutEffect(() => { if (pila.current) mostrar(pila.current, vista) }, [vista])

  const tocar = (f: Franja, tarjeta: HTMLElement) => {
    const rutas = f.rutas.filter(permitido)
    entrar(tarjeta, vista, f.id, () => {
      if (!grupo && rutas.length > 1) sec.abrir(f.id)
      else nav(rutas[0])
    })
  }
  const volver = () => { if (pila.current) salir(pila.current, sec.volver) }

  return (
    <div className="fr solo-movil">
      {grupo ? <div className="fr-cab"><CabeceraSeccion titulo={grupo.titulo} volver={volver} /></div>
        : pendientes > 0 && (
          <button type="button" className="fr-pend" onClick={verPendientes}>
            <b>{pendientes}</b>{pendientes === 1 ? 'pendiente hoy' : 'pendientes hoy'}<IcChevronDerecha size={16} />
          </button>
        )}
      <nav ref={pila} className="fr-pila" aria-label={grupo ? grupo.titulo : 'Secciones'}>
        {lista.map((f, n) => {
          const tono = tonos[lista.length > 1 ? Math.round((n * (tonos.length - 1)) / (lista.length - 1)) : 0]
          return (
            <button key={f.id} type="button" className={claros.has(tono) ? 'fr-item claro' : 'fr-item'} style={{ background: tono }} data-id={f.id} onClick={(e) => tocar(f, e.currentTarget)}>
              {cloneElement(permitido(f.rutas.find(permitido)!)!.icono as ReactElement<{ size?: number }>, { size: 26 })}
              <span><b>{f.titulo}</b><small>{f.detalle}</small></span>
              {!!f.aviso && <em aria-label={`${f.aviso} pendientes`}>{f.aviso}</em>}
            </button>
          )
        })}
      </nav>
    </div>
  )
}
