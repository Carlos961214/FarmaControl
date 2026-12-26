import { useEffect, useRef, useState, type ChangeEvent, type CSSProperties } from 'react'
import { Link as RouterLink, useNavigate, useParams } from 'react-router-dom'
import { quitarFondo, tieneFondoBlanco } from '../utils/fondoBlanco'
import FotoProducto from '../components/FotoProducto'
import EscanerCamara from '../components/EscanerCamara'
import { leerCodigoEnFotos } from '../utils/codigoBarras'
import * as api from '../api/store'
import { ApiError, type DatosProductoAnalizado, type EvidenciaReconocimiento, type ItemCatalogo, type MotivoApagado, type PrincipioEnProducto, type UnidadContenido } from '../api/types'
import { Falta, Panel, Tile } from '../components/ui'
import { IcAlerta, IcBasura, IcCamara, IcChevronIzquierda, IcMas, IcSubir } from '../components/iconos'
import { cop, miles } from '../utils/formato'
import {
  cambiosFormularioOCR,
  puedeGuardarTrasOCR,
  principiosFormularioOCR,
} from './producto-ocr-state'
import { useMovil } from '../utils/useMovil'
import { BarraPasos, BotonSiguiente, PiePasos } from '../components/Pasos'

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

/** Miniatura de una foto elegida, con la cara de la caja que se esperaba en ese turno. */
function MiniaturaFoto({ foto, indice, quitar }: { foto: File; indice: number; quitar: () => void }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    const u = URL.createObjectURL(foto)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [foto])
  const guia = GUIA_FOTOS[indice] ?? GUIA_FOTOS[GUIA_FOTOS.length - 1]
  return (
    <figure className="pf-foto">
      {url && <img src={url} alt={`Foto ${indice + 1}: ${guia.titulo}`} />}
      <figcaption>
        <b>{indice + 1}. {guia.titulo}</b>
        <small>{(foto.size / 1024).toFixed(0)} KB</small>
      </figcaption>
      <button type="button" className="pf-foto-x" aria-label={`Quitar foto ${indice + 1}`} onClick={quitar}>×</button>
    </figure>
  )
}

function presentarValorEvidencia(valor: unknown): string {
  if (typeof valor === 'object' && valor !== null && !Array.isArray(valor)) {
    return Object.values(valor)
      .filter((parte): parte is string | number => typeof parte === 'string' || typeof parte === 'number')
      .join(' ')
  }
  return String(valor)
}

function NotaEvidencia({ etiqueta, dato, revisado }: {
  etiqueta: string
  dato: EvidenciaReconocimiento<unknown>
  revisado: boolean
}) {
  const valorLeido = dato.valor === null ? null : presentarValorEvidencia(dato.valor)
  const textoOriginal = dato.texto_original?.replace(/\s+/g, ' ').slice(0, 80)

  return (
    <div className={`ocr-evidencia ${dato.valor === null ? 'sin-dato' : ''}`}>
      <b>{etiqueta}</b>
      <span>{valorLeido === null ? 'No reconocido' : `Leído: ${valorLeido}`}</span>
      {textoOriginal && textoOriginal !== valorLeido && <small>Texto OCR: {textoOriginal}</small>}
      <small>
        {dato.valor === null
          ? 'Completa este campo manualmente.'
          : `${dato.fuente === 'codigo_barras' ? 'Código de barras' : dato.fuente === 'catalogo' ? 'Coincidencia exacta de catálogo' : 'OCR'} · ${revisado ? 'Revisado por el usuario' : 'Pendiente de revisión'}${dato.confianza === null ? '' : ` · confianza OCR ${Math.round(dato.confianza * 100)}%`}`}
      </small>
    </div>
  )
}

export default function ProductoForm() {
  const { id } = useParams()
  const db = api.useDb()
  const movil = useMovil()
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
  // En el celular el formulario va por pasos; al editar se empieza en los datos
  const [paso, setPaso] = useState(existente ? 2 : 1)
  useEffect(() => { window.scrollTo(0, 0) }, [paso])
  const mostrar = (n: number): CSSProperties => (!movil || paso === n ? { display: 'contents' } : { display: 'none' })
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
    setRevisadoOCR(false)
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
      if (existente) await api.editarProducto(existente.id, datos)
      else await api.crearProducto(datos)
      nav('/catalogo')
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

  return (
    <>
      {movil && <BarraPasos etapas={['Escanear', 'Datos', 'Venta', 'Principios', 'Revisión']} paso={paso} />}
      <div className="hd">
        <div>
          {movil && <RouterLink to="/catalogo" className="m-back"><IcChevronIzquierda size={16} />Catálogo</RouterLink>}
          <h1>{existente ? `Editar ${existente.nombreComercial}` : 'Nuevo producto'}</h1>
          <p>El registro impreso no confirma por sí solo su vigencia sanitaria.</p>
        </div>
      </div>

      <div className="col2 pf" style={{ '--c1': '1.7fr' } as CSSProperties}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20, minWidth: 0 }}>
          <div style={mostrar(1)}>
          <Panel titulo="Escanear caja" subtitulo="El reconocimiento sugiere datos; revisa y corrige todo antes de guardar.">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="pf-ocr" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" className={`b lg ${fotosOCR.length >= MAX_FOTOS_OCR ? 'off' : 'p'}`} disabled={fotosOCR.length >= MAX_FOTOS_OCR} onClick={() => camaraOCR.current?.click()}><IcCamara size={16} />{fotosOCR.length >= MAX_FOTOS_OCR ? 'Máximo 4 fotos' : GUIA_FOTOS[fotosOCR.length].boton}</button>
                <button type="button" className="b s lg" onClick={() => archivosOCR.current?.click()}><IcSubir size={16} />Elegir fotos</button>
                <button type="button" className={`b lg ${fotosOCR.length && !cargandoOCR ? 's' : 'off'}`} disabled={!fotosOCR.length || cargandoOCR} onClick={() => void analizarCaja()}>
                  {cargandoOCR ? 'Analizando…' : 'Analizar caja'}
                </button>
                <input ref={camaraOCR} type="file" accept="image/jpeg,image/png" capture="environment" hidden onChange={(e) => void seleccionarFotosOCR(e)} />
                <input ref={archivosOCR} type="file" accept="image/jpeg,image/png" multiple hidden onChange={(e) => void seleccionarFotosOCR(e)} />
              </div>
              {fotosOCR.length < 2 && (
                <ol className="pf-guia" aria-label="Fotos recomendadas">
                  {GUIA_FOTOS.slice(0, 2).map((g, i) => (
                    <li key={g.titulo} className={i < fotosOCR.length ? 'hecho' : i === fotosOCR.length ? 'actual' : ''}>
                      <span className="pf-guia-n" aria-hidden="true">{i < fotosOCR.length ? '✓' : i + 1}</span>
                      <span><b>{g.titulo}</b><small>{g.detalle}</small></span>
                    </li>
                  ))}
                </ol>
              )}
              <ul className="pf-consejos" aria-label="Consejos para las fotos">
                <li>Con 2 fotos bien enfocadas suele bastar (máximo 4).</li>
                <li>Acércate hasta que la letra pequeña se lea.</li>
                <li>Evita reflejos y sombras sobre la caja.</li>
              </ul>
              {cargandoOCR && (
                <div role="status" aria-live="polite" className="pf-progreso">
                  {['Enviando fotos', 'Leyendo la caja', 'Verificando los datos'].map((paso, i) => (
                    <span key={paso} className={i < pasoOCR ? 'hecho' : i === pasoOCR ? 'activo' : ''}>
                      <i aria-hidden="true" />{paso}{i === pasoOCR ? '…' : ''}
                    </span>
                  ))}
                </div>
              )}
              {codigoEnFoto && codigoEnFoto === f.ean && (
                <div role="status" className="msg ok"><span>Código de barras leído en la foto: <b className="mono">{codigoEnFoto}</b>. Confírmalo con la caja.</span></div>
              )}
              {fotosOCR.length > 0 && (
                <div className="pf-fotos">
                  {fotosOCR.map((foto, i) => (
                    <MiniaturaFoto key={`${foto.name}-${foto.size}-${i}`} foto={foto} indice={i} quitar={() => quitarFotoOCR(i)} />
                  ))}
                </div>
              )}
              {errorOCR && <div role="alert" className="msg ba"><IcAlerta size={18} /><span>{errorOCR}</span></div>}
              {analisisOCR && (
                <>
                  <div role="status" className="msg in">
                    <span>Resultado de Gemini (Google AI Studio). No se ha guardado ningún producto. Confirma los datos contra el empaque y consulta una fuente oficial para la vigencia INVIMA.</span>
                  </div>
                  {existente && (
                    <div role="status" className="msg wa">
                      <span>En edición se conservan los valores sin evidencia OCR y los principios activos existentes no se reemplazan automáticamente. Revisa y edita los campos necesarios.</span>
                    </div>
                  )}
                  <div className="ocr-evidencias">
                    <NotaEvidencia etiqueta="Nombre comercial" dato={analisisOCR.evidencia_campos.nombre_comercial} revisado={revisadoOCR} />
                    <NotaEvidencia etiqueta="Forma farmacéutica" dato={analisisOCR.evidencia_campos.forma_farmaceutica} revisado={revisadoOCR} />
                    <NotaEvidencia etiqueta="Presentación" dato={analisisOCR.evidencia_campos.presentacion} revisado={revisadoOCR} />
                    <NotaEvidencia etiqueta="Contenido" dato={analisisOCR.evidencia_campos.contenido} revisado={revisadoOCR} />
                    <NotaEvidencia etiqueta="Unidad de contenido" dato={analisisOCR.evidencia_campos.contenido_unidad} revisado={revisadoOCR} />
                    <NotaEvidencia etiqueta="Laboratorio" dato={analisisOCR.evidencia_campos.laboratorio} revisado={revisadoOCR} />
                    <NotaEvidencia etiqueta="Registro INVIMA (texto impreso, no vigencia)" dato={analisisOCR.evidencia_campos.registro_invima} revisado={revisadoOCR} />
                    <NotaEvidencia etiqueta="Código EAN/GTIN" dato={analisisOCR.evidencia_campos.ean} revisado={revisadoOCR} />
                    {analisisOCR.evidencia_campos.principios_activos.map((dato, i) => (
                      <NotaEvidencia key={`principio-${i}`} etiqueta={`Principio activo ${i + 1}`} dato={dato} revisado={revisadoOCR} />
                    ))}
                  </div>
                  {(analisisOCR.relaciones_catalogo.forma_farmaceutica.sugerencia || analisisOCR.relaciones_catalogo.presentacion.sugerencia) && (
                    <div className="msg wa">
                      <span>
                        Sugerencias para elegir o crear manualmente:
                        {analisisOCR.relaciones_catalogo.forma_farmaceutica.sugerencia && ` forma «${analisisOCR.relaciones_catalogo.forma_farmaceutica.sugerencia}»`}
                        {analisisOCR.relaciones_catalogo.presentacion.sugerencia && ` · presentación «${analisisOCR.relaciones_catalogo.presentacion.sugerencia}»`}
                      </span>
                    </div>
                  )}
                  {sugerenciasPrincipios.length > 0 && (
                    <div className="msg wa">
                      <span>
                        Principios activos sugeridos como texto OCR, sin coincidencia exacta en catálogo: {sugerenciasPrincipios.join(', ')}. Confirma su identidad antes de guardar o crear una entrada de catálogo.
                      </span>
                    </div>
                  )}
                  <label className="ocr-confirmacion">
                    <input type="checkbox" checked={revisadoOCR} onChange={(e) => setRevisadoOCR(e.target.checked)} />
                    Revisé los textos reconocidos contra la caja. Esto no verifica la vigencia legal del registro INVIMA.
                  </label>
                  <details>
                    <summary className="b g sm">Ver texto OCR original</summary>
                    <div className="ocr-texto">{analisisOCR.ocr.fotos.map((foto, i) => <p key={`texto-${i}`}>{foto.texto || 'Sin texto reconocido en esta foto.'}</p>)}</div>
                  </details>
                </>
              )}
            </div>
          </Panel>
          </div>

          <div style={mostrar(2)}>
          <Panel titulo="Datos del producto">
            <div className="g2">
              <label className={`fl ${analisisOCR?.evidencia_campos.nombre_comercial.valor !== null && analisisOCR ? 'ocr-reconocido' : ''}`}>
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
                reconocido={!!analisisOCR?.evidencia_campos.forma_farmaceutica.valor}
              />
              {analisisOCR?.relaciones_catalogo.forma_farmaceutica.sugerencia && (
                <span className="h" style={{ gridColumn: '1 / -1' }}>
                  Sugerencia OCR: {analisisOCR.relaciones_catalogo.forma_farmaceutica.sugerencia}. Elige una coincidencia o crea una forma.
                </span>
              )}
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
                      reconocido={!!analisisOCR?.evidencia_campos.presentacion.valor}
                    />
                  </div>
                  <span className="por" style={{ alignSelf: 'center', color: 'var(--mu)' }}>x</span>
                  <input className={analisisOCR?.evidencia_campos.contenido.valor !== null && analisisOCR ? 'ocr-reconocido' : ''} type="text" inputMode="numeric" aria-label="Cantidad que trae" placeholder="10" value={f.contenido} onChange={(e) => set('contenido', e.target.value.replace(/\D/g, ''))} style={{ width: 90 }} />
                  <select className={analisisOCR?.evidencia_campos.contenido_unidad.valor !== null && analisisOCR ? 'ocr-reconocido' : ''} aria-label="Unidad de la cantidad" value={f.contenidoUnidad ?? ''} onChange={(e) => set('contenidoUnidad', (e.target.value || null) as UnidadContenido | null)} style={{ width: 130 }}>
                    <option value="">Elige unidad</option>
                    <option value="und">unidades</option>
                    <option value="ml">ml</option>
                    <option value="g">g</option>
                  </select>
                </div>
                <span className="h">Por ejemplo: Caja x 30 unidades, Frasco x 120 ml.</span>
                {analisisOCR?.relaciones_catalogo.presentacion.sugerencia && <span className="h">Sugerencia OCR: {analisisOCR.relaciones_catalogo.presentacion.sugerencia}. Elige una coincidencia o crea una presentación.</span>}
              </div>
              <label className={`fl ${analisisOCR?.evidencia_campos.laboratorio.valor !== null && analisisOCR ? 'ocr-reconocido' : ''}`}>
                Laboratorio
                <input type="text" value={f.laboratorio} onChange={(e) => set('laboratorio', e.target.value)} />
              </label>
              <label className={`fl ${analisisOCR?.evidencia_campos.registro_invima.valor !== null && analisisOCR ? 'ocr-reconocido' : ''}`}>
                Registro sanitario INVIMA
                <input className="mono" type="text" placeholder="2020M-0045678" value={f.registroInvima} onChange={(e) => cambiarRegistroInvima(e.target.value.toUpperCase())} />
              </label>
              <label className={`${eanDuplicado || eanCorto ? 'fl err' : 'fl'} ${analisisOCR?.evidencia_campos.ean.valor !== null && analisisOCR ? 'ocr-reconocido' : ''}`}>
                Código de barras de la caja (EAN)
                <input className="mono" type="text" inputMode="numeric" value={f.ean} onChange={(e) => { setCodigoLeido(''); setCodigoEnFoto(null); set('ean', e.target.value.replace(/\D/g, '').slice(0, 14)) }} />
                <span className="h">{enOtro(f.ean) ? 'Ya existe un producto con este código' : f.ean.length < 8 ? 'Ingresa un código EAN/GTIN de 8 a 14 dígitos.' : 'Escanéalo con el lector o escríbelo (8 a 14 dígitos)'}</span>
                <button type="button" className="b s sm" style={{ alignSelf: 'flex-start' }} onClick={() => setEscanerAbierto(true)}><IcCamara size={14} />Escanear código</button>
              </label>
              <div className="ean-extra">
                {f.eansExtra.map((e, i) => (
                  <label key={i} className={enOtro(e) || (e && e.length < 8) ? 'fl err' : 'fl'}>
                    Código de barras adicional {i + 1}
                    <span className="ean-fila">
                      <input className="mono" type="text" inputMode="numeric" value={e} onChange={(ev) => ponerExtra(i, ev.target.value.replace(/\D/g, '').slice(0, 14))} />
                      <button type="button" className="b s sm" onClick={() => set('eansExtra', f.eansExtra.filter((_, j) => j !== i))}>Quitar</button>
                    </span>
                    {(enOtro(e) || (e && e.length < 8)) && <span className="h">{enOtro(e) ? 'Ya existe un producto con este código' : 'De 8 a 14 dígitos.'}</span>}
                  </label>
                ))}
                <div className="ean-fila">
                  <button type="button" className="b s sm" onClick={() => setEscanerAbierto('extra')}><IcCamara size={14} />Escanear otro código</button>
                  <button type="button" className="b s sm" onClick={() => set('eansExtra', [...f.eansExtra, ''])}>Escribir otro código</button>
                </div>
              </div>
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
          </div>

          <div style={mostrar(3)}>
          <Panel titulo="Estado para la venta" subtitulo="La vigencia INVIMA debe verificarse en una fuente oficial.">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <label className="fl" style={{ maxWidth: 420 }}>
                Estado de vigencia del registro INVIMA
                <select
                  aria-label="Estado de vigencia del registro INVIMA"
                  value={f.invimaVigente === null ? 'pendiente' : f.invimaVigente ? 'vigente' : 'no_vigente'}
                  onChange={(e) => set('invimaVigente', e.target.value === 'pendiente' ? null : e.target.value === 'vigente')}
                >
                  <option value="pendiente">Pendiente de consulta oficial</option>
                  <option value="vigente">Vigente — consultado en fuente oficial</option>
                  <option value="no_vigente">No vigente</option>
                </select>
                <span className="h">{f.invimaVigente === null ? 'No se puede guardar hasta verificar este estado.' : f.invimaVigente ? 'La selección fue confirmada por el usuario; el OCR no la valida.' : 'No vigente: el producto no se podrá vender.'}</span>
              </label>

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

          <Panel titulo="Dispensación" subtitulo="Lo que se exige al vender este producto">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
                <button
                  type="button" role="switch" aria-checked={f.requiereFormula || f.controlEspecial} aria-label="Venta bajo fórmula médica"
                  className={f.requiereFormula || f.controlEspecial ? 'tg on' : 'tg no'} style={{ marginTop: 2 }}
                  disabled={f.controlEspecial}
                  onClick={() => set('requiereFormula', !f.requiereFormula)}
                />
                <div style={{ flex: 1 }}>
                  <b style={{ fontWeight: 500 }}>Venta bajo fórmula médica</b>
                  <div className="mu" style={{ fontSize: 12.5 }}>
                    Al vender se pide confirmar que el cliente presentó la fórmula (antibióticos, antihipertensivos y demás medicamentos con receta).
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
                <button
                  type="button" role="switch" aria-checked={f.controlEspecial} aria-label="Medicamento de control especial"
                  className={f.controlEspecial ? 'tg on' : 'tg no'} style={{ marginTop: 2 }}
                  onClick={() => set('controlEspecial', !f.controlEspecial)}
                />
                <div style={{ flex: 1 }}>
                  <b style={{ fontWeight: 500 }}>Medicamento de control especial</b>
                  <div className="mu" style={{ fontSize: 12.5 }}>
                    Monopolio del Estado o sujeto a control del Fondo Nacional de Estupefacientes. Al vender se registran la fórmula, el paciente y el médico, y cada movimiento queda en el libro oficial.
                  </div>
                </div>
              </div>
            </div>
          </Panel>
          </div>

          <div style={mostrar(4)}>
          <ImagenProducto imagen={imagen} cambiar={setImagen} nombre={f.nombreComercial} ocupado={setFotoOcupada} />

          <Panel titulo="Principios activos" subtitulo="Al menos uno, cada uno con su concentración">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {principios.map((p, i) => (
                <div key={i} className="pf-pa" style={{ display: 'flex', gap: 12, alignItems: 'flex-end', flexWrap: 'wrap' }}>
                  <label className={`fl ${analisisOCR?.evidencia_campos.principios_activos[i]?.valor !== null && analisisOCR?.evidencia_campos.principios_activos[i] ? 'ocr-reconocido' : ''}`} style={{ flex: 3, minWidth: 160 }}>
                    Principio activo
                    <input type="text" value={p.nombre} onChange={(e) => { setRevisadoOCR(false); setPrincipios((ps) => ps.map((x, j) => (j === i ? { ...x, nombre: e.target.value } : x))) }} />
                  </label>
                  <label className={`fl ${analisisOCR?.evidencia_campos.principios_activos[i]?.valor !== null && analisisOCR?.evidencia_campos.principios_activos[i] ? 'ocr-reconocido' : ''}`} style={{ flex: 1, minWidth: 90 }}>
                    Concentración
                    <input type="text" value={p.concentracion || ''} onChange={(e) => { setRevisadoOCR(false); setPrincipios((ps) => ps.map((x, j) => (j === i ? { ...x, concentracion: Number(e.target.value.replace(',', '.')) || 0 } : x))) }} />
                  </label>
                  <label className={`fl ${analisisOCR?.evidencia_campos.principios_activos[i]?.valor !== null && analisisOCR?.evidencia_campos.principios_activos[i] ? 'ocr-reconocido' : ''}`} style={{ flex: 1, minWidth: 90 }}>
                    Unidad
                    <select value={p.unidad} onChange={(e) => { setRevisadoOCR(false); setPrincipios((ps) => ps.map((x, j) => (j === i ? { ...x, unidad: e.target.value } : x))) }}>
                      {unidades.map((u) => <option key={u} value={u}>{u}</option>)}
                    </select>
                  </label>
                  <button
                    type="button" className="ib" aria-label="Quitar principio activo"
                    style={{ borderColor: 'var(--bd)', height: 36, width: 36 }}
                    disabled={principios.length === 1}
                    onClick={() => { setRevisadoOCR(false); setPrincipios((ps) => ps.filter((_, j) => j !== i)) }}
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
              <button type="button" className="b s" style={{ alignSelf: 'flex-start' }} onClick={() => { setRevisadoOCR(false); setPrincipios((ps) => [...ps, { nombre: '', concentracion: 0, unidad: 'mg' }]) }}>
                <IcMas size={15} />Agregar principio activo
              </button>
            </div>
          </Panel>
          </div>
        </div>

        <div style={mostrar(5)}>
        <Panel titulo="Así se verá en el catálogo">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="pc">
              {imagen
                ? <FotoProducto src={imagen} nombre={f.nombreComercial || 'Producto'} />
                : <Tile texto={f.nombreComercial || 'P'} />}
              <div>
                <b>{f.nombreComercial || 'Nombre comercial'}</b>
                <small>{db.formas.find((x) => x.id === f.formaId)?.nombre ?? 'Forma'} · {db.presentaciones.find((x) => x.id === f.presentacionId)?.nombre ?? 'Presentación'} x{f.contenido || '?'}{f.contenidoUnidad && f.contenidoUnidad !== 'und' ? ' ' + f.contenidoUnidad : ''} · {f.precioVenta ? cop(Number(f.precioVenta)) : '$0'}</small>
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

            {!movil && <button type="button" className={`b lg ${listo ? 'p' : 'off'}`} style={{ width: '100%' }} disabled={!listo || fotoOcupada} onClick={() => void guardar()}>Guardar producto</button>}
            {!movil && !listo && <Falta items={faltanProducto} />}
            {!movil && <RouterLink className="b s lg" to="/catalogo" style={{ width: '100%' }}>Cancelar</RouterLink>}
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
      </div>
      {movil && (
        <PiePasos atras={paso > 1 ? () => setPaso(paso - 1) : null}>
          {paso < 5
            ? <BotonSiguiente ok={pasoOk(paso)} onClick={() => setPaso(paso + 1)} />
            : <button type="button" className={`b ${listo ? 'p' : 'off'}`} disabled={!listo || fotoOcupada} onClick={() => void guardar()}>{existente ? 'Guardar cambios' : 'Guardar producto'}</button>}
        </PiePasos>
      )}
      {escanerAbierto && (
        <EscanerCamara
          cerrar={() => setEscanerAbierto(false)}
          resumen="Cerrar cámara"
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

const MAX_BYTES = 2 * 1024 * 1024
const LADO = 1200 // px: el fondo se quita con la foto grande y el resultado queda en 600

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

function ImagenProducto({ imagen, cambiar, nombre, ocupado }: { imagen: string | null; cambiar: (v: string | null) => void; nombre: string; ocupado: (v: boolean) => void }) {
  const [blanco, setBlanco] = useState(true)
  useEffect(() => {
    let vivo = true
    if (imagen) void tieneFondoBlanco(imagen).then((b) => { if (vivo) setBlanco(b) }).catch(() => {})
    return () => { vivo = false }
  }, [imagen])
  const archivo = useRef<HTMLInputElement>(null)
  const camara = useRef<HTMLInputElement>(null)
  const [nombreArchivo, setNombreArchivo] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [limpiando, setLimpiando] = useState(false)
  /** Foto tal como se tomó, para poder volver a ella */
  const [original, setOriginal] = useState<string | null>(null)
  const turno = useRef(0)
  useEffect(() => () => { turno.current++ }, [])
  const ocupar = (v: boolean) => { setLimpiando(v); ocupado(v) }

  const limpiar = async (foto: string) => {
    const mio = ++turno.current
    setError(null)
    ocupar(true)
    try {
      const limpia = await quitarFondo(foto)
      if (mio !== turno.current) return
      if (limpia) { setOriginal(foto); cambiar(limpia) }
      else setError('No se distinguió el producto. Toma la foto más de cerca o sobre una superficie lisa.')
    } catch {
      if (mio === turno.current) setError('No se pudo quitar el fondo. Se guarda la foto como está.')
    }
    if (mio === turno.current) ocupar(false)
  }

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
      setOriginal(null)
      void limpiar(datos)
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
          <div className="mu" style={{ fontSize: 12.5 }} role="status">{limpiando ? 'Quitando el fondo… espera para guardar' : 'JPG o PNG · el fondo se vuelve blanco solo'}</div>
          <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
            <button type="button" className="b s sm" onClick={() => camara.current?.click()}><IcCamara size={15} />Tomar foto</button>
            <button type="button" className="b s sm" onClick={() => archivo.current?.click()}><IcSubir size={15} />{imagen ? 'Cambiar imagen' : 'Subir imagen'}</button>
            {imagen && (
              <button type="button" className="b g sm" style={{ color: 'var(--ba)' }} onClick={() => { turno.current++; ocupar(false); setOriginal(null); cambiar(null); setNombreArchivo(null) }}>
                <IcBasura size={15} />Quitar
              </button>
            )}
            {imagen && !limpiando && (original
              ? <button type="button" className="b g sm" onClick={() => { cambiar(original); setOriginal(null) }}>Usar la original</button>
              : !blanco && <button type="button" className="b g sm" onClick={() => void limpiar(imagen)}>Quitar fondo</button>)}
          </div>
          {error && <div className="h" style={{ color: 'var(--ba)', fontSize: 12.5, marginTop: 8 }}>{error}</div>}
        </div>
      </div>
      <input ref={archivo} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={elegir} />
      <input ref={camara} type="file" accept="image/*" capture="environment" hidden onChange={elegir} />
    </Panel>
  )
}
