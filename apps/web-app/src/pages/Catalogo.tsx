import { EtiquetaDispensacion } from '../components/EtiquetaDispensacion'
import { useState } from 'react'
import { Link as RouterLink, useNavigate } from 'react-router-dom'
import { useAvisos } from '../components/Avisos'
import { Dialog } from '@mui/material'
import FotoProducto from '../components/FotoProducto'
import FotosSinFondo from '../components/FotosSinFondo'
import { infoFoto } from '../components/fotoInfo'
import * as api from '../api/store'
import { usePorTandas } from '../utils/porTandas'
import { MOTIVOS_APAGADO } from '../api/store'
import { ApiError, type MotivoApagado, type Producto } from '../api/types'
import { Buscar, Encabezado, Filtros, presentacion, principios } from '../components/diseno'
import { Hoja } from '../components/Hoja'
import { IcLapiz, IcMas } from '../components/iconos'
import { apilar } from '../components/pila'
import { cop, miles } from '../utils/formato'
import { useMovil } from '../utils/useMovil'

type Filtro = 'todos' | 'venta' | 'apagados'

export default function Catalogo() {
  const db = api.useDb()
  const nav = useNavigate()
  const movil = useMovil()
  const avisar = useAvisos()
  const [filtro, setFiltro] = useState<Filtro>('todos')
  const [texto, setTexto] = useState('')
  const [apagar, setApagar] = useState<Producto | null>(null)
  const [precio, setPrecio] = useState<{ p: Producto; valor: string } | null>(null)

  // Celular: producto cuya ficha está abierta (por id, para que refleje los cambios al momento)
  const [fichaId, setFichaId] = useState<string | null>(null)
  const ficha = db.productos.find((p) => p.id === fichaId)

  const noVendible = (p: Producto) => !p.aLaVenta || !p.invimaVigente
  const lista = db.productos.filter((p) => (filtro === 'todos' ? p.activo : filtro === 'apagados' ? !p.activo || noVendible(p) : p.activo && !noVendible(p)))
  const { limite, centinela } = usePorTandas(lista.length, filtro)

  const intentar = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn()
      apilar(ok)
    } catch (e) {
      apilar((e as ApiError).message, { tono: 'mal' })
    }
  }

  const alternarVenta = (p: Producto) => {
    if (p.aLaVenta) {
      setApagar(p)
    } else {
      void api.editarProducto(p.id, { aLaVenta: true })
        .then(() => avisar(`${p.nombreComercial} encendido para la venta.`, { deshacer: () => api.editarProducto(p.id, { aLaVenta: false }) }))
        .catch((e: unknown) => apilar((e as ApiError).message, { tono: 'mal' }))
    }
  }

  const opciones: [Filtro, string][] = [['todos', 'Todos'], ['venta', 'A la venta'], ['apagados', 'No se venden']]

  const cambiarInvima = (p: Producto) => {
    const antes = p.invimaVigente
    void api.editarProducto(p.id, { invimaVigente: !antes })
      .then(() => avisar(`Registro INVIMA de ${p.nombreComercial} marcado como ${antes ? 'no vigente' : 'vigente'}.`, { deshacer: () => api.editarProducto(p.id, { invimaVigente: antes }) }))
      .catch((e: unknown) => apilar((e as ApiError).message, { tono: 'mal' }))
  }

  const iniciales = (nombre: string) => nombre.split(/\s+/).map((x) => x[0]).join('').slice(0, 2).toUpperCase()
  const llano = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  const buscado = llano(texto.trim())
  const encontrados = buscado ? lista.filter((p) => llano(`${p.nombreComercial} ${principios(p)} ${api.codigosDe(p).join(' ')}`).includes(buscado)) : lista

  const estadoDe = (p: Producto) => !p.invimaVigente ? 'INVIMA no vigente' : !p.aLaVenta ? 'Apagado' : 'A la venta'
  const vendible = (p: Producto) => p.aLaVenta && p.invimaVigente
  const foto = (p: Producto, lado: number) => p.imagenUrl
    ? <FotoProducto src={p.imagenUrl} nombre={p.nombreComercial} size={lado} info={infoFoto(p)} />
    : <span className="d-cat-ini" aria-hidden="true">{iniciales(p.nombreComercial)}</span>
  const precioBoton = (p: Producto) => (
    <button type="button" className="d-cat-precio" aria-label={`Cambiar precio de ${p.nombreComercial}`} onClick={() => setPrecio({ p, valor: String(p.precioVenta) })}>
      {cop(p.precioVenta)}<IcLapiz size={16} />
    </button>
  )
  const interruptor = (p: Producto) => (
    <button type="button" role="switch" aria-checked={p.aLaVenta} aria-label={`A la venta: ${p.nombreComercial}`} className="d-sw" onClick={() => alternarVenta(p)}><span /></button>
  )
  const nombre = (p: Producto) => (
    <button type="button" className="d-cat-nombre" onClick={() => (movil ? setFichaId(p.id) : nav(`/catalogo/${p.id}`))} aria-label={`${movil ? 'Ver' : 'Editar'} ${p.nombreComercial}`}>
      {p.nombreComercial}{p.activo ? '' : ' (desactivado)'}
    </button>
  )

  const buscador = <Buscar valor={texto} cambiar={setTexto} />
  const filtros = <Filtros etiqueta="Filtrar" opciones={opciones} valor={filtro} elegir={setFiltro} />
  const vacio = encontrados.length === 0 && <p style={{ margin: 0 }}>No hay productos en esta vista.</p>
  const nuevoBoton = <RouterLink className={movil ? 'd-bt p g ancho' : 'd-bt p'} to="/catalogo/nuevo"><IcMas size={20} />Nuevo producto</RouterLink>

  return (
    <>
      {movil ? (
        <>
          <h1 className="t-barra solo-pc">Catálogo</h1>
          {buscador}
          <div className="d-carril">{filtros}</div>
          <FotosSinFondo productos={db.productos.filter((p) => p.activo)} />
          <ul className="d-cat-lista">
            {encontrados.slice(0, limite).map((p) => (
              <li key={p.id}>
                <span className="d-foto" style={{ width: 96, height: 96 }}>{foto(p, 90)}</span>
                <div>
                  {nombre(p)}
                  <span className="s">{principios(p)}</span>
                  <EtiquetaDispensacion p={p} />
                  <span className="f">{precioBoton(p)}{interruptor(p)}</span>
                  <span className={`e ${vendible(p) ? 'd-mas' : 'd-menos'}`}>{estadoDe(p)}</span>
                </div>
              </li>
            ))}
          </ul>
          {centinela}
          {vacio}
          <div className="d-pie">{nuevoBoton}</div>
        </>
      ) : (
        <>
          <Encabezado titulo="Catálogo">{nuevoBoton}</Encabezado>
          <div className="d-entre">{buscador}{filtros}</div>
          <FotosSinFondo productos={db.productos.filter((p) => p.activo)} />
          <div className="d-cat">
            {encontrados.slice(0, limite).map((p) => (
              <article key={p.id} className={p.activo ? undefined : 'off'}>
                <div className="img">{foto(p, 150)}</div>
                <div className="datos">
                  {nombre(p)}
                  <span className="s">{principios(p)}</span>
                  <span className="s">{presentacion(p)}</span>
                  <EtiquetaDispensacion p={p} />
                  <div className="f">{precioBoton(p)}{interruptor(p)}</div>
                  <div className="f2">
                    <span className={vendible(p) ? 'd-mas' : 'd-menos'}>{estadoDe(p)}</span>
                    <button type="button" className="d-enlace" aria-label={`Cambiar el registro INVIMA de ${p.nombreComercial}`} onClick={() => cambiarInvima(p)}>Cambiar INVIMA</button>
                  </div>
                </div>
              </article>
            ))}
          </div>
          {centinela}
          {vacio}
        </>
      )}

      <Hoja
        abierta={!!ficha}
        onCerrar={() => setFichaId(null)}
        titulo={ficha && (
          <span className="m-ficha-cab">
            {ficha.imagenUrl
              ? <FotoProducto src={ficha.imagenUrl} nombre={ficha.nombreComercial} size={56} />
              : <span className="m-ficha-ini" aria-hidden="true">{iniciales(ficha.nombreComercial)}</span>}
            <span>
              {ficha.nombreComercial}
              <small>{[principios(ficha), presentacion(ficha)].filter(Boolean).join(' · ')}</small>
            </span>
          </span>
        )}
      >
        {ficha && (
          <div className="m-ficha">
            <div className="m-sw">
              <div>
                <b>Registro INVIMA</b>
                <small><span className="mono">{ficha.registroInvima}</span> · <span className={ficha.invimaVigente ? 'pos' : 'neg'}>{ficha.invimaVigente ? 'Vigente' : 'No vigente'}</span></small>
              </div>
              <button type="button" role="switch" aria-checked={ficha.invimaVigente} aria-label={`Registro INVIMA vigente de ${ficha.nombreComercial}`} className={ficha.invimaVigente ? 'tg on' : 'tg no'} onClick={() => cambiarInvima(ficha)} />
            </div>
            <p className="m-ficha-ean">{api.stock(ficha.id).total} cajas · Código de barras <span className="mono">{api.codigosDe(ficha).join(' · ')}</span></p>
            <button type="button" className="m-ficha-editar" onClick={() => { setFichaId(null); nav(`/catalogo/${ficha.id}`) }}>Editar producto</button>
          </div>
        )}
      </Hoja>

      <Dialog open={!!apagar} onClose={() => setApagar(null)} maxWidth="xs" fullWidth slotProps={{ paper: { className: 'd-dialogo' } }}>
        <h2>¿Por qué apagas {apagar?.nombreComercial}?</h2>
        <p className="d-gris">Al escanearlo, la venta dirá «Producto apagado: no vender».</p>
        {Object.entries(MOTIVOS_APAGADO).map(([k, v]) => (
          <button
            key={k}
            type="button"
            className="d-opcion"
            onClick={() => {
              const p = apagar!
              setApagar(null)
              void intentar(() => api.editarProducto(p.id, { aLaVenta: false, motivoApagado: k as MotivoApagado }), `${p.nombreComercial} apagado para la venta.`)
            }}
          >
            {v}
          </button>
        ))}
        <button type="button" className="d-bt t ancho" onClick={() => setApagar(null)}>Cancelar</button>
      </Dialog>

      <Dialog open={!!precio} onClose={() => setPrecio(null)} maxWidth="xs" fullWidth slotProps={{ paper: { className: 'd-dialogo' } }}>
        <h2>{precio?.p.nombreComercial}</h2>
        <label className="d-campo">
          Precio de venta por caja
          <input autoFocus value={miles(precio?.valor ?? '')} inputMode="numeric" onChange={(e) => precio && setPrecio({ ...precio, valor: e.target.value.replace(/\D/g, '') })} />
        </label>
        <p className="d-gris">IVA incluido. Es el precio que sale al vender.</p>
        <div className="d-dos">
          <button type="button" className="d-bt ancho" onClick={() => setPrecio(null)}>Cancelar</button>
          <button
            type="button"
            className="d-bt p ancho"
            disabled={!precio?.valor}
            onClick={() => {
              const pr = precio!
              setPrecio(null)
              void intentar(() => api.editarProducto(pr.p.id, { precioVenta: Number(pr.valor) }), `Precio de ${pr.p.nombreComercial} actualizado a ${cop(Number(pr.valor))}.`)
            }}
          >
            Guardar precio
          </button>
        </div>
      </Dialog>

    </>
  )
}

