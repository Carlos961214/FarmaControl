import { EtiquetaDispensacion } from '../components/EtiquetaDispensacion'
import { useState } from 'react'
import { Link as RouterLink, useNavigate } from 'react-router-dom'
import { useAvisos } from '../components/Avisos'
import { Dialog, DialogActions, DialogContent, DialogTitle } from '@mui/material'
import FotoProducto from '../components/FotoProducto'
import { infoFoto } from '../components/fotoInfo'
import * as api from '../api/store'
import { usePorTandas } from '../utils/porTandas'
import { MOTIVOS_APAGADO } from '../api/store'
import { ApiError, type MotivoApagado, type Producto } from '../api/types'
import { Panel, Tile, Vacio } from '../components/ui'
import { Hoja } from '../components/Hoja'
import { IcAlerta, IcLapiz, IcMas } from '../components/iconos'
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

  const listaMovil = (
    <>
      <section className="m-hero">
        <h1>Catálogo</h1>
      </section>

      <div className="m-chips" role="tablist">
        {pestanas.map(([v, etiqueta, n]) => (
          <button key={v} type="button" role="tab" aria-selected={filtro === v} className={filtro === v ? 'on' : ''} onClick={() => setFiltro(v)}>
            {etiqueta}{n !== null && <span className="num">{n}</span>}
          </button>
        ))}
      </div>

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
                <b>{p.nombreComercial}</b>
                <small>{api.nombreForma(p)} · {api.textoPresentacion(p)}</small>
                <span className="m-vit-ab">
                  <span className="num">{cop(p.precioVenta)}</span>
                  <em className={cajas ? 'num' : 'num no'} aria-label={`${cajas} cajas`}>{cajas}</em>
                </span>
              </button>
            )
          })}
          {centinela}
        </div>
      )}

      <p className="m-nota">
        Un producto apagado o con el registro INVIMA no vigente no se puede vender. Un producto con movimientos no se elimina: se desactiva y su historial se conserva.
      </p>

      <RouterLink className="m-fab m-fab-r" to="/catalogo/nuevo" aria-label="Nuevo producto"><IcMas size={26} /></RouterLink>

      <Hoja
        abierta={!!ficha}
        onCerrar={() => setFichaId(null)}
        titulo={ficha && (
          <span className="m-ficha-cab">
            {ficha.imagenUrl
              ? <FotoProducto src={ficha.imagenUrl} nombre={ficha.nombreComercial} size={56} directa />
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
          <h1>Catálogo</h1>
          <p>{db.productos.filter((p) => p.activo).length} productos activos. Aquí se fija el precio y se enciende o apaga cada producto para la venta.</p>
        </div>
        <RouterLink className="b p" to="/catalogo/nuevo"><IcMas size={16} />Nuevo producto</RouterLink>
      </div>

      <div className="tabs">
        {pestanas.map(([v, etiqueta, n]) => (
          <button key={v} type="button" className={filtro === v ? 'on' : ''} onClick={() => setFiltro(v)}>
            {etiqueta}{n !== null && <> <span className="mu num">{n}</span></>}
          </button>
        ))}
      </div>

      <Panel sinPadding>
        <div className="tbl">
          <table className="tarj">
            <thead>
              <tr>
                <th>Producto</th><th>Principios activos</th><th>Registro INVIMA</th><th>Código de barras</th>
                <th className="r">Precio</th><th className="r">Cajas</th><th>A la venta</th><th />
              </tr>
            </thead>
            <tbody>
              {lista.slice(0, limite).map((p) => (
                <tr key={p.id} className={p.activo ? undefined : 'off'}>
                  <td>
                    <div className="pc">
                      {p.imagenUrl
                        ? <FotoProducto src={p.imagenUrl} nombre={p.nombreComercial} info={infoFoto(p)} />
                        : <Tile texto={p.nombreComercial} />}
                      <div>
                        <b>{p.nombreComercial}</b>
                        <small>{api.nombreForma(p)} · {api.textoPresentacion(p)}{p.activo ? '' : ' · desactivado'}</small>
                      </div>
                    </div>
                  </td>
                  <td data-label="Principios activos" className="full">
                    {p.principios.map((x) => (
                      <span className="pi" key={x.nombre}>{x.nombre} {String(x.concentracion).replace('.', ',')} {x.unidad}</span>
                    ))}
                    <EtiquetaDispensacion p={p} />
                  </td>
                  <td data-label="Registro INVIMA">
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <span className="mono">{p.registroInvima}</span>
                      <span className="tgl">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={p.invimaVigente}
                          aria-label={`Registro INVIMA vigente de ${p.nombreComercial}`}
                          className={p.invimaVigente ? 'tg on' : 'tg no'}
                          onClick={() => cambiarInvima(p)}
                        />
                        <span className={p.invimaVigente ? 'ok' : 'ba'}>{p.invimaVigente ? 'Vigente' : 'No vigente'}</span>
                      </span>
                    </div>
                  </td>
                  <td className="mono" data-label="Código de barras">{api.codigosDe(p).join(' · ')}</td>
                  <td className="r num" data-label="Precio" style={{ fontWeight: 600 }}>
                    <button type="button" className="lnk" style={{ color: 'var(--tx)', fontWeight: 600 }} onClick={() => setPrecio({ p, valor: String(p.precioVenta) })}>
                      {cop(p.precioVenta)}
                    </button>
                  </td>
                  <td className="r" data-label="Cajas">{api.stock(p.id).total}</td>
                  <td data-label="A la venta">
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <span className="tgl">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={p.aLaVenta}
                          aria-label={`A la venta ${p.nombreComercial}`}
                          className={p.aLaVenta ? 'tg on' : 'tg no'}
                          onClick={() => alternarVenta(p)}
                        />
                        <span className={p.aLaVenta ? 'ok' : 'ba'}>{p.aLaVenta ? 'Encendido' : 'Apagado'}</span>
                      </span>
                      {!p.aLaVenta && p.motivoApagado && (
                        <small className="mu" style={{ fontSize: 11.5, maxWidth: 170, whiteSpace: 'normal' }}>{MOTIVOS_APAGADO[p.motivoApagado]}</small>
                      )}
                      {p.aLaVenta && !p.invimaVigente && (
                        <small style={{ fontSize: 11.5, color: 'var(--ba)', maxWidth: 170, whiteSpace: 'normal' }}>No se vende: INVIMA</small>
                      )}
                    </div>
                  </td>
                  <td className="r edit">
                    <button type="button" className="ib" aria-label={`Editar ${p.nombreComercial}`} onClick={() => nav(`/catalogo/${p.id}`)}>
                      <IcLapiz size={17} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {centinela}
          {lista.length === 0 && <Vacio>No hay productos en esta vista.</Vacio>}
        </div>
      </Panel>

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

