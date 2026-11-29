import { useRef, useState, type ChangeEvent, type CSSProperties } from 'react'
import { Link as RouterLink, useNavigate, useParams } from 'react-router-dom'
import FotoProducto from '../components/FotoProducto'
import * as api from '../api/store'
import { ApiError, type ItemCatalogo, type MotivoApagado, type PrincipioEnProducto, type UnidadContenido } from '../api/types'
import { Panel, Tile } from '../components/ui'
import { IcAlerta, IcBasura, IcCamara, IcMas, IcSubir } from '../components/iconos'
import { cop, miles } from '../utils/formato'

const unidades = ['mg', 'g', 'mcg', 'ml', 'mg/5 ml', 'UI', '%']

export default function ProductoForm() {
  const { id } = useParams()
  const db = api.useDb()
  const nav = useNavigate()
  const existente = id ? db.productos.find((p) => p.id === id) : undefined

  const [f, setF] = useState(() => ({
    nombreComercial: existente?.nombreComercial ?? '',
    formaId: existente?.formaId ?? '',
    presentacionId: existente?.presentacionId ?? '',
    contenido: existente ? String(existente.contenido) : '',
    contenidoUnidad: existente?.contenidoUnidad ?? ('und' as UnidadContenido),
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
  const [imagen, setImagen] = useState<string | null>(existente?.imagenUrl ?? null)

  if (id && !existente) {
    return (
      <div role="alert" className="msg ba">
        <IcAlerta size={18} />
        <span>El producto no existe. <RouterLink to="/catalogo">Volver al catálogo</RouterLink></span>
      </div>
    )
  }

  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }))
  const eanDuplicado = f.ean.length >= 8 && db.productos.some((p) => api.mismoEan(p.ean, f.ean) && p.id !== id)
  const eanCorto = !!f.ean && f.ean.length < 8
  const principiosOk = principios.length > 0 && principios.every((p) => p.nombre.trim() && p.concentracion > 0)
  const presentacionOk = !!f.formaId && !!f.presentacionId && Number(f.contenido) > 0
  const listo = principiosOk && presentacionOk && !eanDuplicado && !eanCorto && !!f.nombreComercial.trim()

  const guardar = async () => {
    if (!listo) return
    setError(null)
    const datos = {
      nombreComercial: f.nombreComercial.trim(),
      formaId: f.formaId,
      presentacionId: f.presentacionId,
      contenido: Number(f.contenido),
      contenidoUnidad: f.contenidoUnidad,
      laboratorio: f.laboratorio.trim(),
      registroInvima: f.registroInvima.trim(),
      invimaVigente: f.invimaVigente,
      ean: f.ean,
      stockMinimo: Number(f.stockMinimo || 0),
      precioVenta: Number(f.precioVenta || 0),
      aLaVenta: f.aLaVenta,
      motivoApagado: f.aLaVenta ? null : f.motivoApagado,
      imagenUrl: imagen,
      principios: principios.map((p) => ({ ...p, nombre: p.nombre.trim().toLowerCase() })),
    }
    try {
      if (existente) await api.editarProducto(existente.id, datos)
      else await api.crearProducto(datos)
      nav('/catalogo')
    } catch (e) {
      setError((e as ApiError).message)
    }
  }

  return (
    <>
      <div className="hd">
        <div>
          <h1>{existente ? `Editar ${existente.nombreComercial}` : 'Nuevo producto'}</h1>
          <p>Los campos con datos del registro INVIMA deben coincidir con la caja.</p>
        </div>
      </div>

      <div className="col2" style={{ '--c1': '1.7fr' } as CSSProperties}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20, minWidth: 0 }}>
          <Panel titulo="Datos del producto">
            <div className="g2">
              <label className="fl">
                Nombre comercial
                <input type="text" value={f.nombreComercial} onChange={(e) => set('nombreComercial', e.target.value)} />
              </label>
              <SelectorCatalogo
                etiqueta="Forma farmacéutica"
                lista={db.formas}
                valor={f.formaId}
                cambiar={(v) => set('formaId', v)}
                crear={api.crearForma}
                ejemplo="Óvulo, gotas, gel…"
              />
              <div className="fl" style={{ gridColumn: '1 / -1' }}>
                Presentación
                <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start', flexWrap: 'wrap' }}>
                  <div style={{ flex: '1 1 220px', maxWidth: 360, minWidth: 0 }}>
                    <SelectorCatalogo
                      etiqueta="Empaque"
                      oculta
                      lista={db.presentaciones}
                      valor={f.presentacionId}
                      cambiar={(v) => set('presentacionId', v)}
                      crear={api.crearPresentacion}
                      ejemplo="Estuche, pote, bolsa…"
                    />
                  </div>
                  <span className="por" style={{ alignSelf: 'center', color: 'var(--mu)' }}>x</span>
                  <input type="text" inputMode="numeric" aria-label="Cantidad que trae" placeholder="10" value={f.contenido} onChange={(e) => set('contenido', e.target.value.replace(/\D/g, ''))} style={{ width: 90 }} />
                  <select aria-label="Unidad de la cantidad" value={f.contenidoUnidad} onChange={(e) => set('contenidoUnidad', e.target.value as UnidadContenido)} style={{ width: 130 }}>
                    <option value="und">unidades</option>
                    <option value="ml">ml</option>
                    <option value="g">g</option>
                  </select>
                </div>
                <span className="h">Por ejemplo: Caja x 30 unidades, Frasco x 120 ml.</span>
              </div>
              <label className="fl">
                Laboratorio
                <input type="text" value={f.laboratorio} onChange={(e) => set('laboratorio', e.target.value)} />
              </label>
              <label className="fl">
                Registro sanitario INVIMA
                <input className="mono" type="text" placeholder="2020M-0045678" value={f.registroInvima} onChange={(e) => set('registroInvima', e.target.value.toUpperCase())} />
              </label>
              <label className={eanDuplicado || eanCorto ? 'fl err' : 'fl'}>
                Código de barras de la caja (EAN)
                <input className="mono" type="text" inputMode="numeric" value={f.ean} onChange={(e) => set('ean', e.target.value.replace(/\D/g, '').slice(0, 14))} />
                <span className="h">{eanDuplicado ? 'Ya existe un producto con este código' : 'Escanéalo con el lector o escríbelo (8 a 14 dígitos)'}</span>
              </label>
              <label className="fl">
                Stock mínimo (cajas disponibles)
                <input type="text" inputMode="numeric" value={f.stockMinimo} onChange={(e) => set('stockMinimo', e.target.value.replace(/\D/g, ''))} />
                <span className="h">Debajo de este número llega un aviso para pedir</span>
              </label>
              <label className="fl">
                Precio de venta por caja
                <input className="num" type="text" inputMode="numeric" value={miles(f.precioVenta)} onChange={(e) => set('precioVenta', e.target.value.replace(/\D/g, ''))} />
                <span className="h">IVA incluido. Es el precio que sale al vender.</span>
              </label>
            </div>
          </Panel>

          <Panel titulo="Estado para la venta" subtitulo="Si alguno está apagado, el producto no se puede vender.">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
                <button
                  type="button" role="switch" aria-checked={f.invimaVigente} aria-label="Registro INVIMA vigente"
                  className={f.invimaVigente ? 'tg on' : 'tg no'} style={{ marginTop: 2 }}
                  onClick={() => set('invimaVigente', !f.invimaVigente)}
                />
                <div style={{ flex: 1 }}>
                  <b style={{ fontWeight: 500 }}>Registro INVIMA vigente</b>
                  <div className="mu" style={{ fontSize: 12.5 }}>
                    {f.invimaVigente ? 'Coincide con la caja y sigue vigente.' : 'No vigente: no se puede vender.'}
                  </div>
                </div>
                <span className={f.invimaVigente ? 't ok' : 't ba'}>{f.invimaVigente ? 'Vigente' : 'No vigente'}</span>
              </div>

              <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
                <button
                  type="button" role="switch" aria-checked={f.aLaVenta} aria-label="Producto encendido para la venta"
                  className={f.aLaVenta ? 'tg on' : 'tg no'} style={{ marginTop: 2 }}
                  onClick={() => set('aLaVenta', !f.aLaVenta)}
                />
                <div style={{ flex: 1 }}>
                  <b style={{ fontWeight: 500 }}>Producto encendido para la venta</b>
                  <div className="mu" style={{ fontSize: 12.5 }}>
                    Apágalo cuando no se deba vender por un motivo distinto a la rotación: retiro del laboratorio, alerta sanitaria o revisión de calidad.
                  </div>
                </div>
                <span className={f.aLaVenta ? 't ok' : 't ba'}>{f.aLaVenta ? 'Encendido' : 'Apagado'}</span>
              </div>

              {!f.aLaVenta && (
                <label className="fl" style={{ marginLeft: 52 }}>
                  Motivo del apagado
                  <select value={f.motivoApagado} onChange={(e) => set('motivoApagado', e.target.value as MotivoApagado)}>
                    {Object.entries(api.MOTIVOS_APAGADO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                  <span className="h">Se muestra al vender: «Producto apagado: no vender».</span>
                </label>
              )}
            </div>
          </Panel>

          <ImagenProducto imagen={imagen} cambiar={setImagen} nombre={f.nombreComercial} />

          <Panel titulo="Principios activos" subtitulo="Al menos uno, cada uno con su concentración">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {principios.map((p, i) => (
                <div key={i} style={{ display: 'flex', gap: 12, alignItems: 'flex-end', flexWrap: 'wrap' }}>
                  <label className="fl" style={{ flex: 3, minWidth: 160 }}>
                    Principio activo
                    <input type="text" value={p.nombre} onChange={(e) => setPrincipios((ps) => ps.map((x, j) => (j === i ? { ...x, nombre: e.target.value } : x)))} />
                  </label>
                  <label className="fl" style={{ flex: 1, minWidth: 90 }}>
                    Concentración
                    <input type="text" value={p.concentracion || ''} onChange={(e) => setPrincipios((ps) => ps.map((x, j) => (j === i ? { ...x, concentracion: Number(e.target.value.replace(',', '.')) || 0 } : x)))} />
                  </label>
                  <label className="fl" style={{ flex: 1, minWidth: 90 }}>
                    Unidad
                    <select value={p.unidad} onChange={(e) => setPrincipios((ps) => ps.map((x, j) => (j === i ? { ...x, unidad: e.target.value } : x)))}>
                      {unidades.map((u) => <option key={u} value={u}>{u}</option>)}
                    </select>
                  </label>
                  <button
                    type="button" className="ib" aria-label="Quitar principio activo"
                    style={{ borderColor: 'var(--bd)', height: 36, width: 36 }}
                    disabled={principios.length === 1}
                    onClick={() => setPrincipios((ps) => ps.filter((_, j) => j !== i))}
                  >
                    <IcBasura size={17} />
                  </button>
                </div>
              ))}
              {!principiosOk && (
                <div role="alert" className="msg ba">
                  <IcAlerta size={18} />
                  <span>Agrega al menos un principio activo con su concentración para poder guardar.</span>
                </div>
              )}
              <button type="button" className="b s" style={{ alignSelf: 'flex-start' }} onClick={() => setPrincipios((ps) => [...ps, { nombre: '', concentracion: 0, unidad: 'mg' }])}>
                <IcMas size={15} />Agregar principio activo
              </button>
            </div>
          </Panel>
        </div>

        <Panel titulo="Así se verá en el catálogo">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="pc">
              {imagen
                ? <FotoProducto src={imagen} nombre={f.nombreComercial || 'Producto'} />
                : <Tile texto={f.nombreComercial || 'P'} />}
              <div>
                <b>{f.nombreComercial || 'Nombre comercial'}</b>
                <small>{db.formas.find((x) => x.id === f.formaId)?.nombre ?? 'Forma'} · {db.presentaciones.find((x) => x.id === f.presentacionId)?.nombre ?? 'Presentación'} x{f.contenido || '?'}{f.contenidoUnidad === 'und' ? '' : ' ' + f.contenidoUnidad} · {f.precioVenta ? cop(Number(f.precioVenta)) : '$0'}</small>
              </div>
            </div>
            <div>
              {principios.filter((p) => p.nombre).map((p, i) => (
                <span className="pi" key={i}>{p.nombre.toLowerCase()} {String(p.concentracion).replace('.', ',')} {p.unidad}</span>
              ))}
            </div>
            <p className="mu" style={{ fontSize: 12.5 }}>
              Aparecerá al buscar cualquiera de sus principios activos.{!existente && ' Empieza con 0 cajas hasta su primera entrada.'}
            </p>

            {error && <div role="alert" className="msg ba"><IcAlerta size={18} /><span>{error}</span></div>}

            <button type="button" className={`b lg ${listo ? 'p' : 'off'}`} style={{ width: '100%' }} onClick={() => void guardar()}>Guardar producto</button>
            <RouterLink className="b s lg" to="/catalogo" style={{ width: '100%' }}>Cancelar</RouterLink>
            {existente && existente.activo && (
              <button type="button" className="b g lg" style={{ width: '100%', color: 'var(--ba)' }} onClick={() => {
                void api.editarProducto(existente.id, { activo: false })
                  .then(() => nav('/catalogo'))
                  .catch((e: unknown) => setError((e as ApiError).message))
              }}>
                Desactivar producto
              </button>
            )}
            {existente && !existente.activo && (
              <button type="button" className="b g lg" style={{ width: '100%' }} onClick={() => {
                void api.editarProducto(existente.id, { activo: true })
                  .catch((e: unknown) => setError((e as ApiError).message))
              }}>Reactivar</button>
            )}
          </div>
        </Panel>
      </div>
    </>
  )
}

const NUEVA = '__nueva__'

/** Lista desplegable que permite crear un valor nuevo sin salir del formulario. */
function SelectorCatalogo({ etiqueta, lista, valor, cambiar, crear, ejemplo, oculta }: {
  etiqueta: string
  lista: ItemCatalogo[]
  valor: string
  cambiar: (id: string) => void
  crear: (nombre: string) => Promise<ItemCatalogo>
  ejemplo: string
  oculta?: boolean
}) {
  const [creando, setCreando] = useState(false)
  const [nombre, setNombre] = useState('')
  const [error, setError] = useState<string | null>(null)
  const que = etiqueta.toLowerCase()

  const guardar = async () => {
    try {
      const item = await crear(nombre)
      cambiar(item.id)
      setCreando(false)
      setNombre('')
      setError(null)
    } catch (e) {
      setError((e as ApiError).message)
    }
  }

  const cuerpo = creando ? (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ display: 'flex', gap: 6 }}>
        <input
          autoFocus type="text" aria-label={`Nueva ${que}`} placeholder={ejemplo} value={nombre}
          onChange={(e) => { setNombre(e.target.value); setError(null) }}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void guardar() } if (e.key === 'Escape') setCreando(false) }}
          style={{ flex: 1, minWidth: 0 }}
        />
        <button type="button" className={`b ${nombre.trim() ? 'p' : 'off'}`} style={{ height: 36 }} onClick={() => void guardar()}>Agregar</button>
        <button type="button" className="b g" style={{ height: 36 }} onClick={() => { setCreando(false); setError(null) }}>Cancelar</button>
      </div>
      {error && <span className="h" style={{ color: 'var(--ba)' }}>{error}</span>}
    </div>
  ) : (
    <select
      aria-label={etiqueta}
      value={valor}
      onChange={(e) => (e.target.value === NUEVA ? setCreando(true) : cambiar(e.target.value))}
    >
      <option value="" disabled>Elige…</option>
      {lista.filter((x) => x.activo || x.id === valor).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')).map((x) => (
        <option key={x.id} value={x.id}>{x.nombre}</option>
      ))}
      <option value={NUEVA}>+ Crear nueva {que}…</option>
    </select>
  )

  if (oculta) return cuerpo
  return (
    <div className="fl">
      {etiqueta}
      {cuerpo}
      {!creando && <span className="h">¿No está en la lista? Elige «Crear nueva».</span>}
    </div>
  )
}

const MAX_BYTES = 2 * 1024 * 1024
const LADO = 600 // px: suficiente para verla en catálogo, inventario y venta

/** Reduce la foto a 600 px y la guarda como JPEG liviano. */
function comprimir(archivo: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(archivo)
    const img = new Image()
    img.onload = () => {
      const escala = Math.min(1, LADO / Math.max(img.width, img.height))
      const c = document.createElement('canvas')
      c.width = Math.round(img.width * escala)
      c.height = Math.round(img.height * escala)
      const ctx = c.getContext('2d')!
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, c.width, c.height)
      ctx.drawImage(img, 0, 0, c.width, c.height)
      URL.revokeObjectURL(url)
      resolve(c.toDataURL('image/jpeg', 0.85))
    }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('No se pudo leer la imagen.')) }
    img.src = url
  })
}

function ImagenProducto({ imagen, cambiar, nombre }: { imagen: string | null; cambiar: (v: string | null) => void; nombre: string }) {
  const archivo = useRef<HTMLInputElement>(null)
  const camara = useRef<HTMLInputElement>(null)
  const [nombreArchivo, setNombreArchivo] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const elegir = async (e: ChangeEvent<HTMLInputElement>) => {
    const a = e.target.files?.[0]
    e.target.value = ''
    if (!a) return
    setError(null)
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'].includes(a.type) && !a.type.startsWith('image/')) {
      setError('Elige una imagen JPG o PNG.')
      return
    }
    // Las fotos de la cámara pesan más de 2 MB: se reducen antes de validar el tamaño final
    try {
      const datos = await comprimir(a)
      if (datos.length * 0.75 > MAX_BYTES) {
        setError('La imagen supera los 2 MB incluso reducida. Usa otra foto.')
        return
      }
      cambiar(datos)
      setNombreArchivo(a.name)
    } catch (err) {
      setError((err as Error).message)
    }
  }

  return (
    <Panel titulo="Imagen del producto" subtitulo="Foto de la caja por el frente. Ayuda a reconocerla en inventario y al dispensar.">
      <div className="up">
        {imagen ? (
          <FotoProducto src={imagen} nombre={nombre || 'Producto'} size={96} />
        ) : (
          <button
            type="button"
            onClick={() => archivo.current?.click()}
            aria-label="Subir imagen"
            style={{ width: 96, height: 96, borderRadius: 10, border: '1.5px dashed var(--bd)', background: 'var(--bg)', color: 'var(--mu)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
          >
            <IcSubir size={24} />
          </button>
        )}
        <div style={{ flex: 1, minWidth: 0 }}>
          <b style={{ fontWeight: 500, overflowWrap: 'anywhere' }}>{imagen ? (nombreArchivo ?? 'Imagen guardada') : 'Sin imagen'}</b>
          <div className="mu" style={{ fontSize: 12.5 }}>JPG o PNG · máximo 2 MB · fondo claro</div>
          <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
            <button type="button" className="b s sm" onClick={() => camara.current?.click()}><IcCamara size={15} />Tomar foto</button>
            <button type="button" className="b s sm" onClick={() => archivo.current?.click()}><IcSubir size={15} />{imagen ? 'Cambiar imagen' : 'Subir imagen'}</button>
            {imagen && (
              <button type="button" className="b g sm" style={{ color: 'var(--ba)' }} onClick={() => { cambiar(null); setNombreArchivo(null) }}>
                <IcBasura size={15} />Quitar
              </button>
            )}
          </div>
          {error && <div className="h" style={{ color: 'var(--ba)', fontSize: 12.5, marginTop: 8 }}>{error}</div>}
        </div>
      </div>
      <input ref={archivo} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={elegir} />
      <input ref={camara} type="file" accept="image/*" capture="environment" hidden onChange={elegir} />
    </Panel>
  )
}
