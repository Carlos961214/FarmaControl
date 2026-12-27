// Inicio del celular: las secciones apiladas en franjas. Las que agrupan varias pantallas (Inventario,
// Normativa) abren sus propias franjas; la abierta vive en la dirección (?s=), así «atrás» vuelve al inicio.
import { useLayoutEffect, useRef } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { itemsNav } from '../layout/nav'
import type { Rol } from '../api/types'
import { CabeceraSeccion, useSeccion } from './Secciones'
import { IcChevronDerecha } from './iconos'
import IcFranja from './iconosFranjas'
import { entrar, mostrar, salir } from './franjasAnim'

interface Franja { id: string; titulo: string; detalle: string; rutas: string[]; aviso?: number }

/** Del más oscuro al más claro; con menos secciones se reparten para conservar el degradado. */
const tonos = ['#22393D', '#2E4A4F', '#3B6A70', '#35777E', '#6DB8BC', '#85CED1', '#DCEFF0']
const claros = new Set(['#6DB8BC', '#85CED1', '#DCEFF0'])
/** Alto de cada tarjeta y distancia entre ellas sin comprimir (iguales que en h5.css). */
const ALTO = 170
const PASO = 124
const MIN_ASOMA = 11
/** Lo mínimo para que en la última quepan icono, nombre y detalle. */
const MIN_ULTIMA = 88
/** Hasta dónde se había deslizado cada vista. */
const posiciones = new Map<string, number>()

export default function FranjasInicio({ rol, cuarentena, faltantes, pendientes, verPendientes }: { rol: Rol; cuarentena: number; faltantes: number; pendientes: number; verPendientes: () => void }) {
  const sec = useSeccion()
  const nav = useNavigate()
  const permitido = (ruta: string) => itemsNav.find((i) => i.ruta === ruta && i.roles.includes(rol) && !i.proximamente)
  const veCuarentena = !!permitido('/cuarentena')

  const principales: Franja[] = [
    { id: 'vender', titulo: 'Vender', detalle: 'Escanear y cobrar', rutas: ['/vender'] },
    { id: 'entrada', titulo: 'Registrar entrada', detalle: 'Recibir mercancía', rutas: ['/entrada'] },
    { id: 'inventario', titulo: 'Inventario', detalle: 'Existencias y conteos', rutas: ['/inventario', '/conteos', '/cuarentena', '/historial'], aviso: (veCuarentena ? cuarentena : 0) + faltantes },
    { id: 'normativa', titulo: 'Normativa', detalle: permitido('/control-especial') ? 'Temperatura y control especial' : 'Temperatura y humedad', rutas: ['/ambiente', '/control-especial'] },
    { id: 'reportes', titulo: 'Reportes', detalle: 'Ventas y vencimientos', rutas: ['/reportes'] },
    { id: 'catalogo', titulo: 'Catálogo', detalle: 'Productos de la farmacia', rutas: ['/catalogo'] },
    { id: 'usuarios', titulo: 'Usuarios y ajustes', detalle: 'Equipo y avisos', rutas: ['/usuarios'] },
  ]
  const hijas: Record<string, Franja> = {
    '/inventario': { id: '/inventario', titulo: 'Ver inventario', detalle: 'Existencias por lote', rutas: ['/inventario'] },
    '/conteos': { id: '/conteos', titulo: 'Conteos', detalle: 'Metas y misiones', rutas: ['/conteos'], aviso: faltantes },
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
  const caja = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = pila.current
    const marco = caja.current
    // En computador las franjas no se ven
    if (!el || !marco || !marco.getClientRects().length) return
    // La pantalla no se desplaza: la caja llega hasta el borde de abajo y solo se mueven las tarjetas
    document.documentElement.classList.add('fr-fijo')
    const medir = () => {
      marco.style.height = `${window.innerHeight - marco.getBoundingClientRect().top - window.scrollY}px`
      // Si no caben enteras, al abrir todas muestran el mismo alto y la última termina donde acaba su texto,
      // sin sobrante debajo. Si caben (pocas tarjetas), conservan su tamaño de siempre.
      // (en las demás, el tope de abajo descuenta que la última es más corta)
      const n = el.children.length
      const caben = (n - 1) * PASO + ALTO <= el.clientHeight
      const ultima = caben ? ALTO : Math.max(MIN_ULTIMA, el.clientHeight / n)
      const hueco = (el.clientHeight - ultima) / Math.max(1, n - 1)
      el.style.setProperty('--asoma', `${Math.max(MIN_ASOMA, Math.min(PASO, hueco))}px`)
      el.style.setProperty('--ultima', `${ultima}px`)
    }
    medir()
    window.addEventListener('resize', medir)
    const vigia = window.ResizeObserver ? new ResizeObserver(medir) : null
    const main = marco.closest('main')
    if (main) Array.from(main.children).forEach((h) => { if (!h.contains(marco)) vigia?.observe(h) })
    // Al volver, las tarjetas quedan donde estaban
    el.scrollTop = posiciones.get(vista) ?? 0
    const guardar = () => posiciones.set(vista, el.scrollTop)
    el.addEventListener('scroll', guardar, { passive: true })
    mostrar(el, vista)
    return () => {
      document.documentElement.classList.remove('fr-fijo')
      window.removeEventListener('resize', medir)
      el.removeEventListener('scroll', guardar)
      vigia?.disconnect()
    }
  }, [vista, pendientes > 0])

  const tocar = (f: Franja, tarjeta: HTMLElement) => {
    const rutas = f.rutas.filter(permitido)
    entrar(tarjeta, vista, f.id, () => {
      if (!grupo && rutas.length > 1) sec.abrir(f.id)
      else nav(rutas[0])
    })
  }
  const volver = () => { if (pila.current) salir(pila.current, sec.volver) }

  return (
    <>
    {/* Computador: las mismas secciones, colores e iconos, como tarjetas en rejilla */}
    <nav className="fr-rejilla solo-pc" aria-label="Secciones">
      {visibles.map((f, n) => {
        const tono = tonos[visibles.length > 1 ? Math.round((n * (tonos.length - 1)) / (visibles.length - 1)) : 0]
        const rutas = f.rutas.filter(permitido)
        return (
          <div key={f.id} className={claros.has(tono) ? 'fr-caja claro' : 'fr-caja'} style={{ background: tono }}>
            <Link to={rutas[0]}>
              <IcFranja id={f.id} />
              <span><b>{f.titulo}</b><small>{f.detalle}</small></span>
              {!!f.aviso && <em aria-label={`${f.aviso} pendientes`}>{f.aviso}</em>}
            </Link>
            {rutas.length > 1 && (
              <div>{rutas.map((r) => <Link key={r} to={r}>{hijas[r].titulo}</Link>)}</div>
            )}
          </div>
        )
      })}
    </nav>
    <div ref={caja} className="fr solo-movil">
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
            <button key={f.id} type="button" className={claros.has(tono) ? 'fr-item claro' : 'fr-item'} style={{ background: tono, top: n * 11, bottom: n === lista.length - 1 ? 0 : `calc(${lista.length - 1 - n} * var(--asoma, ${PASO}px) + var(--ultima, ${ALTO}px) - ${ALTO}px)` }} data-id={f.id} onClick={(e) => tocar(f, e.currentTarget)}>
              <IcFranja id={f.id} />
              <span><b>{f.titulo}</b><small>{f.detalle}</small></span>
              {!!f.aviso && <em aria-label={`${f.aviso} pendientes`}>{f.aviso}</em>}
            </button>
          )
        })}
      </nav>
    </div>
    </>
  )
}
