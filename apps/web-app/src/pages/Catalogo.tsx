import { EtiquetaDispensacion } from '../components/EtiquetaDispensacion'
import { useState } from 'react'
import { Link as RouterLink, useNavigate } from 'react-router-dom'
import { useAvisos } from '../components/Avisos'
import { Dialog, DialogActions, DialogContent, DialogTitle } from '@mui/material'
import FotoProducto from '../components/FotoProducto'
import FotosSinFondo from '../components/FotosSinFondo'
import { infoFoto } from '../components/fotoInfo'
import * as api from '../api/store'
import { usePorTandas } from '../utils/porTandas'
import { MOTIVOS_APAGADO } from '../api/store'
import { ApiError, type MotivoApagado, type Producto } from '../api/types'
import { Vacio } from '../components/ui'
import { Hoja } from '../components/Hoja'
import { IcAlerta, IcBuscar, IcLapiz, IcMas } from '../components/iconos'
import { apilar } from '../components/pila'
import { cop, miles } from '../utils/formato'
import { useMovil } from '../utils/useMovil'

type Filtro = 'activos' | 'apagados' | 'todos'

export default function Catalogo() {
  const db = api.useDb()
  const nav = useNavigate()
  const movil = useMovil()
  const avisar = useAvisos()
  const [filtro, setFiltro] = useState<Filtro>('activos')
  const [texto, setTexto] = useState('')
  const [apagar, setApagar] = useState<Producto | null>(null)
  const [motivo, setMotivo] = useState<MotivoApagado>('retiro_laboratorio')
  const [precio, setPrecio] = useState<{ p: Producto; valor: string } | null>(null)

  // Celular: producto cuya ficha está abierta (por id, para que refleje los cambios al momento)
  const [fichaId, setFichaId] = useState<string | null>(null)
  const ficha = db.productos.find((p) => p.id === fichaId)

  const noVendible = (p: Producto) => !p.aLaVenta || !p.invimaVigente
  const lista = db.productos.filter((p) => (filtro === 'todos' ? true : filtro === 'apagados' ? p.activo && noVendible(p) : p.activo))
  const { limite, centinela } = usePorTandas(lista.length, filtro)
  const nOff = db.productos.filter((p) => p.activo && noVendible(p)).length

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
      setMotivo('retiro_laboratorio')
      setApagar(p)
    } else {
      void api.editarProducto(p.id, { aLaVenta: true })
        .then(() => avisar(`${p.nombreComercial} encendido para la venta.`, { deshacer: () => api.editarProducto(p.id, { aLaVenta: false }) }))
        .catch((e: unknown) => apilar((e as ApiError).message, { tono: 'mal' }))
    }
  }

  const pestanas: [Filtro, string, number | null][] = [
    ['activos', 'Activos', null],
    ['apagados', 'Apagados', nOff],
    ['todos', 'Todos', db.productos.length],
  ]

  const cambiarInvima = (p: Producto) => {
    const antes = p.invimaVigente
    void api.editarProducto(p.id, { invimaVigente: !antes })
      .then(() => avisar(`Registro INVIMA de ${p.nombreComercial} marcado como ${antes ? 'no vigente' : 'vigente'}.`, { deshacer: () => api.editarProducto(p.id, { invimaVigente: antes }) }))
      .catch((e: unknown) => apilar((e as ApiError).message, { tono: 'mal' }))
  }

  const iniciales = (nombre: string) => nombre.split(/\s+/).map((x) => x[0]).join('').slice(0, 2).toUpperCase()
  const principios = (p: Producto) => p.principios.map((x) => `${x.nombre} ${String(x.concentracion).replace('.', ',')} ${x.unidad}`).join(' · ')

  const llano = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  const buscado = llano(texto.trim())
  const encontrados = buscado ? lista.filter((p) => llano(`${p.nombreComercial} ${principios(p)} ${api.codigosDe(p).join(' ')}`).includes(buscado)) : lista

  const listaMovil = (
    <>
      <section className="m-hero">
        <h1 className="t-barra">Catálogo</h1>
      </section>

      <div className="m-chips" role="tablist">
        {pestanas.map(([v, etiqueta, n]) => (
          <button key={v} type="button" role="tab" aria-selected={filtro === v} className={filtro === v ? 'on' : ''} onClick={() => setFiltro(v)}>
            {etiqueta}{n !== null && <span className="num">{n}</span>}
          </button>
        ))}
      </div>

      <FotosSinFondo productos={db.productos.filter((p) => p.activo)} />

      {lista.length === 0 ? (
        <div className="m-vacio"><span>No hay productos en esta vista.</span></div>
      ) : (
        <div className="m-vit">
          {lista.slice(0, limite).map((p) => {
            const cajas = api.stock(p.id).total
            const aviso = !p.activo ? 'Desactivado' : !p.aLaVenta ? 'Apagado' : !p.invimaVigente ? 'INVIMA' : null
            return (
              <button key={p.id} type="button" className={`m-vit-c${p.activo ? '' : ' off'}`} onClick={() => setFichaId(p.id)}>
                <span className="m-vit-ft">
                  {p.imagenUrl ? <img src={p.imagenUrl} alt="" loading="lazy" decoding="async" /> : <span aria-hidden="true">{iniciales(p.nombreComercial)}</span>}
                  {aviso && <i>{aviso}</i>}
                </span>
                <span className="m-vit-tx">
                <b>{p.nombreComercial}</b>
                <small>{api.nombreForma(p)} · {api.textoPresentacion(p)}</small>
                <span className="m-vit-ab">
                  <em className={cajas ? 'num' : 'num no'}>{cajas} {cajas === 1 ? 'caja' : 'cajas'}</em>
                </span>
                </span>
              </button>
            )
          })}
          {centinela}
        </div>
      )}

      <RouterLink className="m-fab m-fab-r" to="/catalogo/nuevo" aria-label="Nuevo producto"><IcMas size={26} /></RouterLink>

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
              <small>{[principios(ficha), api.nombreForma(ficha), api.textoPresentacion(ficha)].filter(Boolean).join(' · ')}</small>
            </span>
          </span>
        )}
      >
        {ficha && (
          <div className="m-ficha">
            <div className="m-ficha-top">
              <EtiquetaDispensacion p={ficha} />
            </div>

            <div className="m-ficha-cifras">
              <button type="button" onClick={() => setPrecio({ p: ficha, valor: String(ficha.precioVenta) })} aria-label={`Cambiar precio de ${ficha.nombreComercial}`}>
                <span>Precio por caja <IcLapiz size={12} /></span>
                <b className="num">{cop(ficha.precioVenta)}</b>
              </button>
              <div>
                <span>Cajas</span>
                <b className="num">{api.stock(ficha.id).total}</b>
              </div>
            </div>

            <div className="m-sw">
              <div>
                <b>A la venta</b>
                <small className={ficha.aLaVenta && ficha.invimaVigente ? '' : 'neg'}>
                  {!ficha.aLaVenta
                    ? (ficha.motivoApagado ? MOTIVOS_APAGADO[ficha.motivoApagado] : 'Apagado')
                    : !ficha.invimaVigente ? 'No se vende: INVIMA no vigente' : 'Se puede vender'}
                </small>
              </div>
              <button type="button" role="switch" aria-checked={ficha.aLaVenta} aria-label={`A la venta ${ficha.nombreComercial}`} className={ficha.aLaVenta ? 'tg on' : 'tg no'} onClick={() => alternarVenta(ficha)} />
            </div>
            <div className="m-sw">
              <div>
                <b>Registro INVIMA</b>
                <small><span className="mono">{ficha.registroInvima}</span> · <span className={ficha.invimaVigente ? 'pos' : 'neg'}>{ficha.invimaVigente ? 'Vigente' : 'No vigente'}</span></small>
              </div>
              <button type="button" role="switch" aria-checked={ficha.invimaVigente} aria-label={`Registro INVIMA vigente de ${ficha.nombreComercial}`} className={ficha.invimaVigente ? 'tg on' : 'tg no'} onClick={() => cambiarInvima(ficha)} />
            </div>

            <p className="m-ficha-ean">Código de barras <span className="mono">{api.codigosDe(ficha).join(' · ')}</span></p>

            <button type="button" className="m-ficha-editar" onClick={() => { setFichaId(null); nav(`/catalogo/${ficha.id}`) }}>Editar producto</button>
          </div>
        )}
      </Hoja>
    </>
  )

  return (
    <>
      {movil ? listaMovil : <>
      <div className="hd">
        <div>
          <h1 className="t-barra">Catálogo</h1>
          <p>{db.productos.filter((p) => p.activo).length} productos activos. Aquí se fija el precio y se enciende o apaga cada producto para la venta.</p>
        </div>
        <RouterLink className="b p" to="/catalogo/nuevo"><IcMas size={16} />Nuevo producto</RouterLink>
      </div>

      <div className="cat-barra">
        <label className="cat-buscar">
          <IcBuscar size={18} />
          <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Producto, principio o código" aria-label="Buscar en el catálogo" />
        </label>
        <div className="tabs">
          {pestanas.map(([v, etiqueta, n]) => (
            <button key={v} type="button" className={filtro === v ? 'on' : ''} onClick={() => setFiltro(v)}>
              {etiqueta}{n !== null && <> <span className="num">{n}</span></>}
            </button>
          ))}
        </div>
      </div>

      <FotosSinFondo productos={db.productos.filter((p) => p.activo)} />

      <div className="cat-rejilla">
        {encontrados.slice(0, limite).map((p) => (
          <article key={p.id} className={p.activo ? 'cat-prod' : 'cat-prod off'}>
            <div className="cat-foto">
              {p.imagenUrl
                ? <FotoProducto src={p.imagenUrl} nombre={p.nombreComercial} size={150} info={infoFoto(p)} />
                : <span aria-hidden="true">{iniciales(p.nombreComercial)}</span>}
              <button type="button" className="ib" aria-label={`Editar ${p.nombreComercial}`} onClick={() => nav(`/catalogo/${p.id}`)}><IcLapiz size={17} /></button>
            </div>
            <div className="cat-datos">
              <b>{p.nombreComercial}{p.activo ? '' : ' (desactivado)'}</b>
              <small>{principios(p)}</small>
              <small>{api.nombreForma(p)} · {api.textoPresentacion(p)}</small>
              <EtiquetaDispensacion p={p} />
              <small>INVIMA <span className="num">{p.registroInvima}</span> · {api.stock(p.id).total} cajas</small>
              <small className="num">{api.codigosDe(p).join(' · ')}</small>
            </div>
            <div className="cat-pie">
              <button type="button" className="cat-precio" aria-label={`Cambiar precio de ${p.nombreComercial}`} onClick={() => setPrecio({ p, valor: String(p.precioVenta) })}>
                <b className="num">{cop(p.precioVenta)}</b><IcLapiz size={14} />
              </button>
              <button type="button" role="switch" aria-checked={p.aLaVenta} aria-label={`A la venta ${p.nombreComercial}`} className={p.aLaVenta ? 'tg on' : 'tg no'} onClick={() => alternarVenta(p)} />
              <span className={p.aLaVenta && p.invimaVigente ? 'pos' : 'neg'}>
                {!p.aLaVenta ? (p.motivoApagado ? MOTIVOS_APAGADO[p.motivoApagado] : 'Apagado') : !p.invimaVigente ? 'No se vende: INVIMA' : 'A la venta'}
              </span>
              <button type="button" role="switch" aria-checked={p.invimaVigente} aria-label={`Registro INVIMA vigente de ${p.nombreComercial}`} className="lnk" onClick={() => cambiarInvima(p)}>
                {p.invimaVigente ? 'INVIMA vigente' : 'INVIMA no vigente'}
              </button>
            </div>
          </article>
        ))}
      </div>
      {centinela}
      {encontrados.length === 0 && <Vacio>No hay productos en esta vista.</Vacio>}

      <p className="mu" style={{ fontSize: 12.5 }}>
        Un producto apagado o con el registro INVIMA no vigente no se puede vender: al escanearlo, la pantalla de venta dice «no vender».
        Un producto con movimientos no se elimina: se desactiva y su historial se conserva.
      </p>
      </>}

      <Dialog open={!!apagar} onClose={() => setApagar(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontSize: 17 }}>Apagar {apagar?.nombreComercial}</DialogTitle>
        <DialogContent>
          <p className="mu" style={{ fontSize: 13.5, marginBottom: 16 }}>Apágalo cuando no se deba vender por un motivo distinto a la rotación.</p>
          <label className="fl">
            Motivo del apagado
            <select value={motivo} onChange={(e) => setMotivo(e.target.value as MotivoApagado)}>
              {Object.entries(MOTIVOS_APAGADO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          <div className="msg wa" style={{ marginTop: 16 }}>
            <IcAlerta size={18} />
            <span>Se mostrará al vender: «Producto apagado: no vender».</span>
          </div>
        </DialogContent>
        <DialogActions>
          <button type="button" className="b s" onClick={() => setApagar(null)}>Cancelar</button>
          <button
            type="button"
            className="b d"
            onClick={() => {
              const p = apagar!
              setApagar(null)
              void intentar(() => api.editarProducto(p.id, { aLaVenta: false, motivoApagado: motivo }), `${p.nombreComercial} apagado para la venta.`)
            }}
          >
            Apagar
          </button>
        </DialogActions>
      </Dialog>

      <Dialog open={!!precio} onClose={() => setPrecio(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontSize: 17 }}>Precio de {precio?.p.nombreComercial}</DialogTitle>
        <DialogContent>
          <label className="fl">
            Precio de venta por caja
            <input autoFocus value={miles(precio?.valor ?? '')} inputMode="numeric" onChange={(e) => precio && setPrecio({ ...precio, valor: e.target.value.replace(/\D/g, '') })} />
            <span className="h">IVA incluido. Es el precio que sale al vender.</span>
          </label>
        </DialogContent>
        <DialogActions>
          <button type="button" className="b s" onClick={() => setPrecio(null)}>Cancelar</button>
          <button
            type="button"
            className="b p"
            onClick={() => {
              const pr = precio!
              setPrecio(null)
              void intentar(() => api.editarProducto(pr.p.id, { precioVenta: Number(pr.valor) }), `Precio de ${pr.p.nombreComercial} actualizado a ${cop(Number(pr.valor))}.`)
            }}
          >
            Guardar precio
          </button>
        </DialogActions>
      </Dialog>

    </>
  )
}

