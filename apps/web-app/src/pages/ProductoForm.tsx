import { useEffect, useRef, useState, type ChangeEvent, type CSSProperties } from 'react'
import ImagenProducto from '../components/ImagenProducto'
import { Link as RouterLink, useNavigate, useParams } from 'react-router-dom'
import EscanerCamara from '../components/EscanerCamara'
import { leerCodigoEnFotos } from '../utils/codigoBarras'
import * as api from '../api/store'
import { ApiError, type DatosProductoAnalizado, type EvidenciaReconocimiento, type ItemCatalogo, type MotivoApagado, type PrincipioEnProducto, type UnidadContenido } from '../api/types'
import { Falta } from '../components/ui'
import { Encabezado, Filtros } from '../components/diseno'
import { IcAlerta, IcBasura, IcCamara, IcMas, IcSubir } from '../components/iconos'
import { cop, miles } from '../utils/formato'
import {
  cambiosFormularioOCR,
  puedeGuardarTrasOCR,
  principiosFormularioOCR,
} from './producto-ocr-state'
import { useMovil } from '../utils/useMovil'

const unidades = ['mg', 'g', 'mcg', 'ml', 'mg/5 ml', 'UI', '%']
const MAX_FOTO_OCR = 2 * 1024 * 1024
const MAX_TOTAL_OCR = 4 * 1024 * 1024
const MAX_FOTOS_OCR = 4
const LADO_OCR = 1600
/** Qué cara pedir en cada foto: el frente trae nombre y concentración; el lateral, registro y fabricante. */
const GUIA_FOTOS = [
  { titulo: 'Frente', detalle: 'Nombre, principio activo y concentración', boton: 'Foto del frente' },
  { titulo: 'Registro INVIMA', detalle: 'Lado con registro, fabricante y código de barras', boton: 'Foto del registro' },
  { titulo: 'Otra cara', detalle: 'Solo si falta algún dato', boton: 'Otra foto' },
  { titulo: 'Otra cara', detalle: 'Solo si falta algún dato', boton: 'Otra foto' },
]

function comprimirFotoOCR(archivo: File, calidad = 0.8, lado = LADO_OCR): Promise<File> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(archivo)
    const img = new Image()
    img.onload = () => {
      const escala = Math.min(1, lado / Math.max(img.width, img.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(img.width * escala)
      canvas.height = Math.round(img.height * escala)
      const contexto = canvas.getContext('2d')
      if (!contexto) {
        URL.revokeObjectURL(url)
        reject(new Error('No se pudo preparar la foto.'))
        return
      }
      contexto.imageSmoothingEnabled = true
      contexto.imageSmoothingQuality = 'high'
      contexto.fillStyle = '#fff'
      contexto.fillRect(0, 0, canvas.width, canvas.height)
      contexto.drawImage(img, 0, 0, canvas.width, canvas.height)
      URL.revokeObjectURL(url)
      canvas.toBlob((blob) => {
        if (!blob) {
          reject(new Error('No se pudo comprimir la foto.'))
          return
        }
        resolve(new File([blob], archivo.name.replace(/\.[^.]+$/, '.jpg'), { type: 'image/jpeg' }))
      }, 'image/jpeg', calidad)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('No se pudo leer la foto. Elige un archivo JPEG o PNG.'))
    }
    img.src = url
  })
}

async function prepararFotosOCR(archivos: File[]): Promise<File[]> {
  for (const archivo of archivos) {
    const extensionPermitida = /\.(jpe?g|png)$/i.test(archivo.name)
    if (!['image/jpeg', 'image/png'].includes(archivo.type) && !(archivo.type === '' && extensionPermitida)) {
      throw new Error('Formato no compatible. Toma la foto en JPEG o elige una imagen JPEG/PNG.')
    }
  }
  // Se prioriza la nitidez de la letra pequeña (registro, concentración): primero se baja
  // un poco la calidad y solo al final la resolución.
  const perfiles = [
    { calidad: 0.85, lado: LADO_OCR },
    { calidad: 0.78, lado: LADO_OCR },
    { calidad: 0.7, lado: 1440 },
    { calidad: 0.62, lado: 1280 },
  ]
  for (const perfil of perfiles) {
    const fotos = await Promise.all(archivos.map((archivo) => comprimirFotoOCR(archivo, perfil.calidad, perfil.lado)))
    if (fotos.every((foto) => foto.size <= MAX_FOTO_OCR) && fotos.reduce((total, foto) => total + foto.size, 0) <= MAX_TOTAL_OCR) {
      return fotos
    }
  }
  throw new Error('No se pudo reducir el conjunto de fotos al máximo de 4 MB. Elige imágenes JPEG más ligeras o toma las fotos con menos fondo.')
}

/** Qué tan segura fue la lectura de un campo, bajo su casilla. */
function Lectura({ dato }: { dato?: EvidenciaReconocimiento<unknown> }) {
  if (!dato) return null
  if (dato.valor === null) return <span className="d-lect wa">No se leyó: escríbelo</span>
  if (dato.fuente === 'codigo_barras') return <span className="d-lect">Leído en la foto</span>
  const n = dato.confianza === null ? null : Math.round(dato.confianza * 100)
  if (n === null) return <span className="d-lect">Leído en la foto</span>
  return n < 90 ? <span className="d-lect wa">Revisa este dato, lectura al {n} %</span> : <span className="d-lect">Lectura al {n} %</span>
}

/** Vista previa de una foto de la caja. */
function VistaFoto({ foto, alt }: { foto: File; alt: string }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    const u = URL.createObjectURL(foto)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [foto])
  return url ? <img src={url} alt={alt} /> : null
}

const ETAPAS = ['Fotos de la caja', 'Datos del producto', 'Precio y condiciones', 'Revisión']
/** Cambiar estos campos no obliga a revisar de nuevo lo leído en las fotos */
const SIN_OCR = ['precioVenta', 'stockMinimo', 'invimaVigente', 'aLaVenta', 'motivoApagado', 'requiereFormula', 'controlEspecial']

/** La clave reinicia el formulario después de guardar un producto nuevo. */
export default function ProductoForm() {
  const { id } = useParams()
  const [vez, setVez] = useState(0)
  return <Formulario key={`${id ?? 'nuevo'}-${vez}`} reiniciar={() => setVez((n) => n + 1)} />
}

function Formulario({ reiniciar }: { reiniciar: () => void }) {
  const { id } = useParams()
  const db = api.useDb()
  const movil = useMovil()
  const campoEan = useRef<HTMLInputElement>(null)
  const nav = useNavigate()
  const existente = id ? db.productos.find((p) => p.id === id) : undefined

  const [f, setF] = useState(() => ({
    nombreComercial: existente?.nombreComercial ?? '',
    formaId: existente?.formaId ?? '',
    presentacionId: existente?.presentacionId ?? '',
    contenido: existente ? String(existente.contenido) : '',
    contenidoUnidad: (existente?.contenidoUnidad ?? 'und') as UnidadContenido | null,
    laboratorio: existente?.laboratorio ?? '',
    registroInvima: existente?.registroInvima ?? '',
    ean: existente?.ean ?? '',
    eansExtra: existente?.eansExtra ?? ([] as string[]),
    stockMinimo: String(existente?.stockMinimo ?? db.configuracion.stockMinimoDefecto),
    precioVenta: existente ? String(existente.precioVenta) : '',
    invimaVigente: existente?.invimaVigente ?? null,
    aLaVenta: existente?.aLaVenta ?? true,
    motivoApagado: (existente?.motivoApagado ?? 'retiro_laboratorio') as MotivoApagado,
    requiereFormula: existente?.requiereFormula ?? false,
    controlEspecial: existente?.controlEspecial ?? false,
  }))
  const [principios, setPrincipios] = useState<PrincipioEnProducto[]>(existente?.principios ?? [{ nombre: '', concentracion: 0, unidad: 'mg' }])
  const [error, setError] = useState<string | null>(null)
  const [imagen, setImagen] = useState<string | null>(existente?.imagenUrl ?? null)
  const [fotoOcupada, setFotoOcupada] = useState(false)
  const [fotosOCR, setFotosOCR] = useState<File[]>([])
  // Originales sin comprimir: al añadir otra foto se comprime desde aquí, no sobre una ya comprimida
  const [originalesOCR, setOriginalesOCR] = useState<File[]>([])
  const [analisisOCR, setAnalisisOCR] = useState<DatosProductoAnalizado | null>(null)
  const [errorOCR, setErrorOCR] = useState<string | null>(null)
  const [cargandoOCR, setCargandoOCR] = useState(false)
  const [revisadoOCR, setRevisadoOCR] = useState(false)
  const [codigoLeido, setCodigoLeido] = useState('')
  const [codigoEnFoto, setCodigoEnFoto] = useState<string | null>(null)
  const [pasoOCR, setPasoOCR] = useState(0)
  const [escanerAbierto, setEscanerAbierto] = useState<boolean | 'extra'>(false)
  // Un producto nuevo va por pasos; al editar se ve todo en una sola página
  const [paso, setPaso] = useState(1)
  const [guardado, setGuardado] = useState<string | null>(null)
  useEffect(() => { window.scrollTo(0, 0) }, [paso, guardado])
  const mostrar = (n: number): CSSProperties => (existente || paso === n ? { display: 'contents' } : { display: 'none' })
  const archivosOCR = useRef<HTMLInputElement>(null)
  const camaraOCR = useRef<HTMLInputElement>(null)

  if (id && !existente) {
    return (
      <div role="alert" className="msg ba">
        <IcAlerta size={18} />
        <span>El producto no existe. <RouterLink to="/catalogo">Volver al catálogo</RouterLink></span>
      </div>
    )
  }

  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => {
    if (!SIN_OCR.includes(k)) setRevisadoOCR(false)
    setF((x) => ({ ...x, [k]: v }))
  }
  const cambiarRegistroInvima = (valor: string) => {
    setRevisadoOCR(false)
    setF((actual) => ({
      ...actual,
      registroInvima: valor,
      ...(actual.registroInvima.trim().toUpperCase() !== valor.trim().toUpperCase()
        ? { invimaVigente: null }
        : {}),
    }))
  }
  // El código principal y los adicionales: ninguno puede pertenecer a otro producto
  const enOtro = (codigo: string) => codigo.length >= 8 && db.productos.some((p) => p.id !== id && api.tieneEan(p, codigo))
  const eanDuplicado = [f.ean, ...f.eansExtra].some(enOtro)
  const extraCorto = f.eansExtra.some((e) => e && e.length < 8)
  const eanCorto = f.ean.length < 8 || extraCorto
  const ponerExtra = (i: number, valor: string) => set('eansExtra', f.eansExtra.map((e, j) => (j === i ? valor : e)))
  const principiosOk = principios.length > 0 && principios.every((p) => p.nombre.trim() && p.concentracion > 0)
  const presentacionOk = !!f.formaId && !!f.presentacionId && Number(f.contenido) > 0 && !!f.contenidoUnidad
  const datosValidos = principiosOk && presentacionOk && !eanDuplicado && !eanCorto && !!f.nombreComercial.trim() && f.invimaVigente !== null
  const pasoOk = (n: number) => n === 2 ? !!f.nombreComercial.trim() && presentacionOk && !eanDuplicado && !eanCorto : n === 3 ? f.invimaVigente !== null : n === 4 ? principiosOk : true
  const listo = puedeGuardarTrasOCR(datosValidos, analisisOCR !== null, revisadoOCR)
  const faltanProducto = [!f.nombreComercial.trim() && 'el nombre comercial', !presentacionOk && 'la forma, la presentación y el contenido', eanCorto && 'el código de barras (8 a 14 dígitos)', eanDuplicado && 'un código de barras distinto', f.invimaVigente === null && 'confirmar el registro INVIMA', !principiosOk && 'los principios activos con su concentración', datosValidos && !listo && 'revisar los datos leídos de las fotos'].filter(Boolean) as string[]
  const sugerenciasPrincipios = analisisOCR?.relaciones_catalogo.principios_activos
    .map((relacion) => relacion.sugerencia)
    .filter((sugerencia): sugerencia is string => !!sugerencia) ?? []

  const guardar = async () => {
    if (!listo || f.invimaVigente === null || f.contenidoUnidad === null) return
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
      eansExtra: [...new Set(f.eansExtra.filter((e) => e && e !== f.ean))],
      stockMinimo: Number(f.stockMinimo || 0),
      precioVenta: Number(f.precioVenta || 0),
      aLaVenta: f.aLaVenta,
      motivoApagado: f.aLaVenta ? null : f.motivoApagado,
      // Control especial implica fórmula médica
      requiereFormula: f.requiereFormula || f.controlEspecial,
      controlEspecial: f.controlEspecial,
      imagenUrl: imagen,
      principios: principios.map((p) => ({ ...p, nombre: p.nombre.trim().toLowerCase() })),
    }
    try {
      if (existente) {
        await api.editarProducto(existente.id, datos)
        nav('/catalogo')
      } else {
        await api.crearProducto(datos)
        setGuardado(datos.nombreComercial)
      }
    } catch (e) {
      setError((e as ApiError).message)
    }
  }

  const seleccionarFotosOCR = async (evento: ChangeEvent<HTMLInputElement>) => {
    const seleccionadas = Array.from(evento.currentTarget.files ?? [])
    evento.currentTarget.value = ''
    if (!seleccionadas.length) return
    if (seleccionadas.length + originalesOCR.length > MAX_FOTOS_OCR) {
      setErrorOCR('Puedes analizar de 1 a 4 fotos.')
      return
    }
    setErrorOCR(null)
    // El código de barras se busca en las fotos originales (más nítidas) mientras se comprimen
    const lecturaCodigo = f.ean ? Promise.resolve(null) : leerCodigoEnFotos(seleccionadas)
    try {
      const originales = [...originalesOCR, ...seleccionadas]
      const preparadas = await prepararFotosOCR(originales)
      setOriginalesOCR(originales)
      setFotosOCR(preparadas)
      const codigo = await lecturaCodigo
      if (codigo) {
        setCodigoLeido(codigo)
        setCodigoEnFoto(codigo)
        setF((actual) => (actual.ean ? actual : { ...actual, ean: codigo }))
      }
      setAnalisisOCR(null)
      setRevisadoOCR(false)
    } catch (e) {
      setErrorOCR((e as Error).message)
    }
  }

  const analizarCaja = async () => {
    const seguir = () => setPaso((n) => (n === 1 ? 2 : n))
    if (!fotosOCR.length) {
      setErrorOCR('Toma o elige una foto de la caja para continuar.')
      return
    }
    setCargandoOCR(true)
    setErrorOCR(null)
    setAnalisisOCR(null)
    setRevisadoOCR(false)
    setPasoOCR(0)
    // Pasos orientativos mientras responde el servidor: la espera no se siente congelada
    const pasos = [window.setTimeout(() => setPasoOCR(1), 1200), window.setTimeout(() => setPasoOCR(2), 6000)]
    try {
      const codigo = codigoLeido || (/^\d{8,14}$/.test(f.ean) ? f.ean : undefined)
      const resultado = await api.analizarFotosProducto(fotosOCR, codigo)
      setAnalisisOCR(resultado)
      setF((actual) => ({
        ...actual,
        ...cambiosFormularioOCR(actual, resultado, !!existente),
      }))
      setPrincipios((actuales) =>
        principiosFormularioOCR(actuales, resultado, !!existente),
      )
      seguir()
    } catch (e) {
      setErrorOCR((e as ApiError).message)
    } finally {
      pasos.forEach((t) => window.clearTimeout(t))
      setCargandoOCR(false)
    }
  }

  const quitarFotoOCR = (indice: number) => {
    setFotosOCR((actuales) => actuales.filter((_, i) => i !== indice))
    setOriginalesOCR((actuales) => actuales.filter((_, i) => i !== indice))
    setAnalisisOCR(null)
    setRevisadoOCR(false)
  }

  if (guardado !== null) {
    return (
      <section role="status" className="d-listo">
        {imagen && <span className="d-foto"><img src={imagen} alt="" /></span>}
        <h2>Producto guardado</h2>
        <p>{guardado} ya está en el catálogo.</p>
        <div>
          <button type="button" className="d-bt p g" onClick={() => { reiniciar(); nav('/entrada') }}>Registrar su primera entrada</button>
          <button type="button" className="d-bt g" onClick={() => { reiniciar(); nav('/catalogo') }}>Volver al catálogo</button>
        </div>
      </section>
    )
  }

  const evidencia = analisisOCR?.evidencia_campos
  const huecos = Math.min(MAX_FOTOS_OCR, Math.max(2, fotosOCR.length + (fotosOCR.length >= 2 ? 1 : 0)))
  const leyendo = cargandoOCR && !existente && paso === 1
  const conFormula = f.requiereFormula || f.controlEspecial
  const forma = db.formas.find((x) => x.id === f.formaId)?.nombre
  const empaque = db.presentaciones.find((x) => x.id === f.presentacionId)?.nombre
  const resumen: [string, string][] = [
    ['Producto', f.nombreComercial || '—'],
    ['Principio activo', principios.filter((p) => p.nombre).map((p) => `${p.nombre.toLowerCase()} ${String(p.concentracion).replace('.', ',')} ${p.unidad}`).join(' + ') || '—'],
    ['Presentación', forma && empaque ? `${forma}, ${empaque.toLowerCase()} x${f.contenido || '?'}${f.contenidoUnidad && f.contenidoUnidad !== 'und' ? ' ' + f.contenidoUnidad : ''}` : '—'],
    ['Laboratorio', f.laboratorio || '—'],
    ['INVIMA', f.registroInvima ? `${f.registroInvima}${f.invimaVigente === false ? ' (no vigente)' : ''}` : '—'],
    ['Precio', f.precioVenta ? cop(Number(f.precioVenta)) : '$0'],
    ['Dispensación', f.controlEspecial ? 'Control especial' : f.requiereFormula ? 'Fórmula médica' : 'Venta libre'],
  ]
  const pasoListo = paso === 2 ? pasoOk(2) && pasoOk(4) && (!analisisOCR || revisadoOCR) : paso === 3 ? pasoOk(3) : true
  const guardarBoton = (
    <button type="button" className="d-bt p g" disabled={!listo || fotoOcupada} onClick={() => void guardar()}>{existente ? 'Guardar cambios' : 'Guardar producto'}</button>
  )
  const desactivar = existente && (
    <button
      type="button" className="d-bt g" style={existente.activo ? { color: 'var(--ba)' } : undefined}
      onClick={() => {
        void api.editarProducto(existente.id, { activo: !existente.activo })
          .then(() => { if (existente.activo) nav('/catalogo') })
          .catch((e: unknown) => setError((e as ApiError).message))
      }}
    >
      {existente.activo ? 'Desactivar producto' : 'Reactivar'}
    </button>
  )
  const nav4 = existente ? (
    <>
      {guardarBoton}
      <RouterLink className="d-bt g" to="/catalogo">Cancelar</RouterLink>
    </>
  ) : (
    <>
      <button type="button" className="d-bt g" onClick={() => (paso === 1 ? nav('/catalogo') : setPaso(paso - 1))}>Atrás</button>
      {paso === 4 ? guardarBoton : paso === 1 && fotosOCR.length > 0 && !analisisOCR ? (
        <button type="button" className="d-bt p g" disabled={cargandoOCR} onClick={() => void analizarCaja()}>{cargandoOCR ? 'Leyendo…' : 'Leer la caja'}</button>
      ) : (
        <button type="button" className="d-bt p g" disabled={!pasoListo} onClick={() => setPaso(paso + 1)}>Siguiente</button>
      )}
    </>
  )
  const campo = (dato: EvidenciaReconocimiento<unknown> | undefined) => (dato && dato.valor !== null ? 'fl ocr-reconocido' : 'fl')

  return (
    <>
      {movil
        ? <h1 className="t-barra solo-pc">{existente ? 'Editar producto' : 'Nuevo producto'}</h1>
        : <Encabezado titulo={existente ? `Editar ${existente.nombreComercial}` : 'Nuevo producto'} />}

      {!existente && (
        <div className="d-pasos" aria-label={`Paso ${paso} de 4: ${ETAPAS[paso - 1]}`}>
          <div aria-hidden="true">{ETAPAS.map((e, i) => <i key={e} className={i < paso ? 'on' : ''} />)}</div>
          <span>Paso {paso} de 4: {ETAPAS[paso - 1]}</span>
        </div>
      )}

      {/* Paso 1: fotos */}
      <div style={mostrar(1)}>
        {leyendo ? (
          <div className="d-leyendo" role="status" aria-live="polite">
            <span className="caja">{fotosOCR[0] && <VistaFoto foto={fotosOCR[0]} alt="" />}<i aria-hidden="true" /></span>
            <strong>Leyendo la caja</strong>
            <span>{['Enviando fotos', 'Leyendo la caja', 'Verificando los datos'][pasoOCR]}…</span>
          </div>
        ) : (
          <>
            <section className="d-tj">
              <div className="d-tj-cab"><h2>Fotos de la caja</h2></div>
              <div className="d-fotos">
                {Array.from({ length: huecos }, (_, i) => {
                  const g = GUIA_FOTOS[i]
                  const foto = fotosOCR[i]
                  return (
                    <div key={i}>
                      {foto ? (
                        <span className="d-toma">
                          <VistaFoto foto={foto} alt={g.titulo} />
                          <button type="button" aria-label={`Quitar foto ${i + 1}`} onClick={() => quitarFotoOCR(i)}>×</button>
                        </span>
                      ) : (
                        <button type="button" className="d-toma vacia" aria-label={g.boton} onClick={() => camaraOCR.current?.click()}><IcCamara size={24} />Tomar foto</button>
                      )}
                      <span><strong>{i === 1 ? 'Lateral' : g.titulo}</strong><small>{i === 0 ? 'Nombre y concentración' : i === 1 ? 'Registro y código' : g.detalle}</small></span>
                    </div>
                  )
                })}
              </div>
              <button type="button" className="d-bt ancho" disabled={fotosOCR.length >= MAX_FOTOS_OCR} onClick={() => archivosOCR.current?.click()}><IcSubir size={20} />Elegir fotos guardadas</button>
              {existente && fotosOCR.length > 0 && (
                <button type="button" className="d-bt p ancho" disabled={cargandoOCR} onClick={() => void analizarCaja()}>{cargandoOCR ? 'Leyendo…' : 'Leer la caja'}</button>
              )}
              <input ref={camaraOCR} type="file" accept="image/jpeg,image/png" capture="environment" hidden onChange={(e) => void seleccionarFotosOCR(e)} />
              <input ref={archivosOCR} type="file" accept="image/jpeg,image/png" multiple hidden onChange={(e) => void seleccionarFotosOCR(e)} />
              {codigoEnFoto && codigoEnFoto === f.ean && <div role="status" className="msg ok"><span>Código de barras leído en la foto: <b>{codigoEnFoto}</b>. Confírmalo con la caja.</span></div>}
              {errorOCR && (
                <div role="alert" className="msg ba">
                  <IcAlerta size={18} />
                  <span>{errorOCR}{!existente && fotosOCR.length > 0 && <> <button type="button" className="d-enlace" onClick={() => setPaso(2)}>Escribir los datos a mano</button></>}</span>
                </div>
              )}
            </section>
            {!existente && (
              <section className="d-tj">
                <div className="d-tj-cab"><h2>Para que se lea bien</h2></div>
                <span>Con 2 fotos bien enfocadas suele bastar, máximo 4.</span>
                <span>Acércate hasta que la letra pequeña se lea.</span>
                <span>Evita reflejos y sombras sobre la caja.</span>
              </section>
            )}
          </>
        )}
      </div>

      {/* Paso 2: datos */}
      <div style={mostrar(2)}>
        {analisisOCR && (
          <div role="status" className="msg in"><span>Los datos salen de las fotos (Gemini, de Google). Compáralos con la caja y corrige lo que haga falta.{existente && ' Lo que no se leyó se conserva.'}</span></div>
        )}
        <div className={fotosOCR.length ? 'd-datos-foto' : undefined}>
          {fotosOCR.length > 0 && (
            <section className="d-tj d-caras">
              {fotosOCR.map((foto, i) => <VistaFoto key={`${foto.name}-${i}`} foto={foto} alt={`${GUIA_FOTOS[i].titulo} de la caja`} />)}
            </section>
          )}
          <section className="d-tj d-form">
            <div className="d-tj-cab"><h2>Datos del producto</h2></div>
            <div className="d-campos">
              <div>
                <label className={campo(evidencia?.nombre_comercial)}>Nombre comercial<input type="text" value={f.nombreComercial} onChange={(e) => set('nombreComercial', e.target.value)} /></label>
                <Lectura dato={evidencia?.nombre_comercial} />
              </div>
              <div>
                <label className={campo(evidencia?.laboratorio)}>Laboratorio<input type="text" value={f.laboratorio} onChange={(e) => set('laboratorio', e.target.value)} /></label>
                <Lectura dato={evidencia?.laboratorio} />
              </div>
              <div>
                <SelectorCatalogo etiqueta="Forma farmacéutica" lista={db.formas} valor={f.formaId} cambiar={(v) => set('formaId', v)} crear={api.crearForma} ejemplo="Óvulo, gotas, gel…" reconocido={!!evidencia?.forma_farmaceutica.valor} />
                <Lectura dato={evidencia?.forma_farmaceutica} />
                {analisisOCR?.relaciones_catalogo.forma_farmaceutica.sugerencia && <span className="d-lect wa">Sugerencia: {analisisOCR.relaciones_catalogo.forma_farmaceutica.sugerencia}. Elígela o crea la forma.</span>}
              </div>
              <div>
                <div className="fl">
                  Presentación
                  <span className="d-pres">
                    <span><SelectorCatalogo etiqueta="Empaque" oculta lista={db.presentaciones} valor={f.presentacionId} cambiar={(v) => set('presentacionId', v)} crear={api.crearPresentacion} ejemplo="Estuche, pote, bolsa…" reconocido={!!evidencia?.presentacion.valor} /></span>
                    <input type="text" inputMode="numeric" aria-label="Cantidad que trae" placeholder="10" value={f.contenido} onChange={(e) => set('contenido', e.target.value.replace(/\D/g, ''))} />
                    <select aria-label="Unidad de la cantidad" value={f.contenidoUnidad ?? ''} onChange={(e) => set('contenidoUnidad', (e.target.value || null) as UnidadContenido | null)}>
                      <option value="">Unidad</option>
                      <option value="und">unidades</option>
                      <option value="ml">ml</option>
                      <option value="g">g</option>
                    </select>
                  </span>
                </div>
                <Lectura dato={evidencia?.presentacion} />
                {analisisOCR?.relaciones_catalogo.presentacion.sugerencia && <span className="d-lect wa">Sugerencia: {analisisOCR.relaciones_catalogo.presentacion.sugerencia}. Elígela o crea la presentación.</span>}
              </div>
              <div>
                <label className={campo(evidencia?.registro_invima)}>Registro INVIMA<input type="text" placeholder="2020M-0045678" value={f.registroInvima} onChange={(e) => cambiarRegistroInvima(e.target.value.toUpperCase())} /></label>
                <Lectura dato={evidencia?.registro_invima} />
              </div>
              <div>
                <label className={eanDuplicado || (eanCorto && f.ean) ? 'fl err' : campo(evidencia?.ean)}>Código de barras (EAN)<input ref={campoEan} type="text" inputMode="numeric" value={f.ean} onChange={(e) => { setCodigoLeido(''); setCodigoEnFoto(null); set('ean', e.target.value.replace(/\D/g, '').slice(0, 14)) }} /></label>
                {enOtro(f.ean) ? <span className="d-lect ba">Ya existe un producto con este código</span> : f.ean && f.ean.length < 8 ? <span className="d-lect wa">De 8 a 14 dígitos</span> : <Lectura dato={evidencia?.ean} />}
                <button type="button" className="d-enlace" onClick={() => setEscanerAbierto(true)}>Escanear código</button>
              </div>
              {f.eansExtra.map((e, i) => (
                <div key={i}>
                  <label className={enOtro(e) || (e && e.length < 8) ? 'fl err' : 'fl'}>Código de barras adicional {i + 1}<input type="text" inputMode="numeric" value={e} onChange={(ev) => ponerExtra(i, ev.target.value.replace(/\D/g, '').slice(0, 14))} /></label>
                  {(enOtro(e) || (e && e.length < 8)) && <span className="d-lect ba">{enOtro(e) ? 'Ya existe un producto con este código' : 'De 8 a 14 dígitos'}</span>}
                  <button type="button" className="d-enlace" onClick={() => set('eansExtra', f.eansExtra.filter((_, j) => j !== i))}>Quitar</button>
                </div>
              ))}
            </div>
            <div className="d-fila">
              <button type="button" className="d-enlace" onClick={() => setEscanerAbierto('extra')}>Escanear otro código</button>
              <button type="button" className="d-enlace" onClick={() => set('eansExtra', [...f.eansExtra, ''])}>Escribir otro código</button>
            </div>

            {principios.map((p, i) => (
              <div key={i} className="d-pa">
                <label className={campo(evidencia?.principios_activos[i])}>Principio activo<input type="text" value={p.nombre} onChange={(e) => { setRevisadoOCR(false); setPrincipios((ps) => ps.map((x, j) => (j === i ? { ...x, nombre: e.target.value } : x))) }} /></label>
                <label className="fl">Concentración<input type="text" inputMode="decimal" value={p.concentracion || ''} onChange={(e) => { setRevisadoOCR(false); setPrincipios((ps) => ps.map((x, j) => (j === i ? { ...x, concentracion: Number(e.target.value.replace(',', '.')) || 0 } : x))) }} /></label>
                <label className="fl">Unidad
                  <select value={p.unidad} onChange={(e) => { setRevisadoOCR(false); setPrincipios((ps) => ps.map((x, j) => (j === i ? { ...x, unidad: e.target.value } : x))) }}>
                    {unidades.map((u) => <option key={u} value={u}>{u}</option>)}
                  </select>
                </label>
                <button type="button" className="ib" aria-label="Quitar principio activo" disabled={principios.length === 1} onClick={() => { setRevisadoOCR(false); setPrincipios((ps) => ps.filter((_, j) => j !== i)) }}><IcBasura size={18} /></button>
              </div>
            ))}
            {sugerenciasPrincipios.length > 0 && <span className="d-lect wa">Sugeridos por la lectura, sin coincidencia exacta: {sugerenciasPrincipios.join(', ')}. Confírmalos.</span>}
            <button type="button" className="d-enlace" style={{ alignSelf: 'flex-start' }} onClick={() => { setRevisadoOCR(false); setPrincipios((ps) => [...ps, { nombre: '', concentracion: 0, unidad: 'mg' }]) }}><IcMas size={15} /> Agregar principio activo</button>

            {analisisOCR && (
              <label className="d-confirmo">
                <input type="checkbox" checked={revisadoOCR} onChange={(e) => setRevisadoOCR(e.target.checked)} />
                Revisé los textos contra la caja. Esto no verifica la vigencia del INVIMA.
              </label>
            )}
          </section>
        </div>
      </div>

      {/* Paso 3: precio y condiciones */}
      <div style={mostrar(3)}>
        <div className="d-mitades">
          <section className="d-tj d-form">
            <div className="d-tj-cab"><h2>Precio y stock</h2></div>
            <label className="fl">Precio de venta por caja (COP)<input type="text" inputMode="numeric" placeholder="6.500" value={miles(f.precioVenta)} onChange={(e) => set('precioVenta', e.target.value.replace(/\D/g, ''))} /></label>
            <label className="fl">Stock mínimo (cajas)<input type="text" inputMode="numeric" value={f.stockMinimo} onChange={(e) => set('stockMinimo', e.target.value.replace(/\D/g, ''))} /></label>
            <p className="d-gris">Debajo del mínimo llega un aviso para pedir.</p>
          </section>
          <section className="d-tj d-form">
            <div className="d-tj-cab"><h2>Condiciones de venta</h2></div>
            <div className="d-grupo">
              <strong>Registro INVIMA</strong>
              <Filtros etiqueta="Estado del registro INVIMA" opciones={[['vigente', 'Vigente'], ['no', 'No vigente']]} valor={f.invimaVigente === null ? '' : f.invimaVigente ? 'vigente' : 'no'} elegir={(v) => set('invimaVigente', v === 'vigente')} />
              <span className="d-gris">Verifícalo en la fuente oficial antes de guardar.</span>
            </div>
            {f.invimaVigente === false && <div role="status" className="msg ba"><IcAlerta size={18} /><span>No vigente: el producto no se podrá vender.</span></div>}
            <div className="d-interruptor">
              <span><strong>Venta bajo fórmula médica</strong><small>Se pide la fórmula al vender</small></span>
              <button type="button" role="switch" aria-checked={conFormula} aria-label="Venta bajo fórmula médica" className="d-sw" disabled={f.controlEspecial} onClick={() => set('requiereFormula', !f.requiereFormula)}><span /></button>
            </div>
            <div className="d-interruptor">
              <span><strong>Control especial</strong><small>Fórmula completa y libro oficial</small></span>
              <button type="button" role="switch" aria-checked={f.controlEspecial} aria-label="Control especial" className="d-sw" onClick={() => set('controlEspecial', !f.controlEspecial)}><span /></button>
            </div>
            <div className="d-interruptor">
              <span><strong>A la venta</strong><small>Apágalo si hay retiro, alerta o revisión de calidad</small></span>
              <button type="button" role="switch" aria-checked={f.aLaVenta} aria-label="Producto encendido para la venta" className="d-sw" onClick={() => set('aLaVenta', !f.aLaVenta)}><span /></button>
            </div>
            {!f.aLaVenta && (
              <label className="fl">Motivo del apagado
                <select value={f.motivoApagado} onChange={(e) => set('motivoApagado', e.target.value as MotivoApagado)}>
                  {Object.entries(api.MOTIVOS_APAGADO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </label>
            )}
          </section>
        </div>
      </div>

      {/* Paso 4: revisión */}
      <div style={mostrar(4)}>
        <section className="d-tj">
          <div className="d-tj-cab"><h2>Así se verá en el catálogo</h2></div>
          <div className="d-revision">
            <span className="img">{imagen ? <img src={imagen} alt={f.nombreComercial} /> : <span className="d-gris">Sin imagen</span>}</span>
            <dl>
              {resumen.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
            </dl>
          </div>
          <p className="d-gris">El fondo de la foto se vuelve blanco solo.{!existente && ' Empieza con 0 cajas hasta su primera entrada.'}</p>
        </section>
        <ImagenProducto imagen={imagen} cambiar={setImagen} nombre={f.nombreComercial} ocupado={setFotoOcupada} sugerida={originalesOCR[0]} />
      </div>

      {error && <div role="alert" className="msg ba"><IcAlerta size={18} /><span>{error}</span></div>}
      {(existente || paso > 1) && !listo && (existente || paso === 4) && <Falta items={faltanProducto} />}
      {!leyendo && (
        <div className={movil ? 'd-pie d-navpasos' : 'd-navpasos'}>
          {nav4}
          {desactivar}
        </div>
      )}

      {escanerAbierto && (
        <EscanerCamara
          cerrar={() => setEscanerAbierto(false)}
          resumen="Cerrar cámara"
          sinEscanear={() => { if (escanerAbierto !== 'extra') campoEan.current?.focus(); setEscanerAbierto(false) }}
          alLeer={(codigo) => {
            if (!/^\d{8,14}$/.test(codigo)) {
              return { ok: false, titulo: 'Código no compatible', detalle: 'Usa un EAN/GTIN de 8 a 14 dígitos.' }
            }
            if (escanerAbierto === 'extra') {
              if ([f.ean, ...f.eansExtra].some((e) => api.mismoEan(e, codigo))) {
                return { ok: false, titulo: 'Ya está en este producto', detalle: 'Escanea un código distinto.' }
              }
              set('eansExtra', [...f.eansExtra.filter(Boolean), codigo])
            } else {
              setCodigoLeido(codigo)
              set('ean', codigo)
            }
            setEscanerAbierto(false)
            return { ok: true, titulo: 'Código leído', detalle: 'Se añadió al formulario.' }
          }}
        />
      )}
    </>
  )
}

const NUEVA = '__nueva__'

/** Lista desplegable que permite crear un valor nuevo sin salir del formulario. */
function SelectorCatalogo({ etiqueta, lista, valor, cambiar, crear, ejemplo, oculta, reconocido }: {
  etiqueta: string
  lista: ItemCatalogo[]
  valor: string
  cambiar: (id: string) => void
  crear: (nombre: string) => Promise<ItemCatalogo>
  ejemplo: string
  oculta?: boolean
  reconocido?: boolean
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
      className={reconocido ? 'ocr-reconocido' : ''}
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
