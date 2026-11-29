import type {
  CatalogoItem,
  DatosExtraidos,
  PrincipioExtraido,
  RelacionCatalogo,
} from './box-vision.service';
import type { OcrResultadoFoto } from './ocr-result.types';

export type FuenteEvidencia = 'ocr' | 'codigo_barras' | 'catalogo';
export type EstadoEvidencia =
  'leido' | 'pendiente_revision' | 'verificado' | 'no_reconocido';

export interface PuntoOcr {
  x?: number | null;
  y?: number | null;
}

export interface EvidenciaCampo<T> {
  valor: T | null;
  texto_original: string | null;
  fuente: FuenteEvidencia | null;
  confianza: number | null;
  estado: EstadoEvidencia;
  bounding_box: PuntoOcr[] | null;
}

export interface EvidenciaProducto {
  nombre_comercial: EvidenciaCampo<string>;
  forma_farmaceutica: EvidenciaCampo<string>;
  presentacion: EvidenciaCampo<string>;
  contenido: EvidenciaCampo<number>;
  contenido_unidad: EvidenciaCampo<'und' | 'ml' | 'g'>;
  principios_activos: EvidenciaCampo<PrincipioExtraido>[];
  laboratorio: EvidenciaCampo<string>;
  registro_invima: EvidenciaCampo<string>;
  ean: EvidenciaCampo<string>;
}

export interface CatalogosParser {
  formas: CatalogoItem[];
  presentaciones: CatalogoItem[];
  principios: CatalogoItem[];
}

export interface ResultadoInterpretacion {
  datos: DatosExtraidos;
  evidencia: EvidenciaProducto;
  relaciones_catalogo: {
    forma_farmaceutica: RelacionCatalogo;
    presentacion: RelacionCatalogo;
    principios_activos: RelacionCatalogo[];
  };
}

interface LineaOcr {
  texto: string;
  confianza: number | null;
  boundingBox: PuntoOcr[] | null;
  imagen: number;
  altura: number;
}

interface HallazgoCatalogo {
  valor: string | null;
  linea?: LineaOcr;
  fuente?: FuenteEvidencia;
}

const UNIDADES_CONCENTRACION = [
  'mg/5 ml',
  'mcg',
  'mg',
  'g',
  'ml',
  'UI',
  '%',
] as const;

function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('es')
    .replace(/\s+/g, ' ')
    .trim();
}

function textoPalabra(palabra: {
  symbols?: Array<{ text?: string | null } | null> | null;
}): string {
  return (palabra.symbols ?? []).map((simbolo) => simbolo?.text ?? '').join('');
}

function puntos(
  vertices:
    Array<{ x?: number | null; y?: number | null } | null> | null | undefined,
): PuntoOcr[] | null {
  if (!vertices) return null;
  return vertices.map((vertice) => ({
    ...(typeof vertice?.x === 'number' ? { x: vertice.x } : {}),
    ...(typeof vertice?.y === 'number' ? { y: vertice.y } : {}),
  }));
}

function altura(vertices: PuntoOcr[] | null): number {
  const ys = vertices
    ?.map((vertex) => vertex.y)
    .filter((y): y is number => typeof y === 'number');
  return ys?.length ? Math.max(...ys) - Math.min(...ys) : 0;
}

function extraerLineas(fotos: OcrResultadoFoto[]): LineaOcr[] {
  const lineas: LineaOcr[] = [];
  fotos.forEach((foto, imagen) => {
    const paginas = foto.anotacion?.pages ?? [];
    for (const pagina of paginas) {
      for (const bloque of pagina?.blocks ?? []) {
        for (const parrafo of bloque?.paragraphs ?? []) {
          const palabras = (parrafo?.words ?? []).filter(
            (palabra): palabra is NonNullable<typeof palabra> => !!palabra,
          );
          const texto = palabras.map(textoPalabra).filter(Boolean).join(' ');
          if (!texto) continue;
          const confianzas = palabras
            .map((palabra) => palabra.confidence)
            .filter((valor): valor is number => typeof valor === 'number');
          const boundingBox = puntos(parrafo?.boundingBox?.vertices);
          lineas.push({
            texto,
            confianza: confianzas.length
              ? confianzas.reduce((suma, valor) => suma + valor, 0) /
                confianzas.length
              : null,
            boundingBox,
            imagen,
            altura: altura(boundingBox),
          });
        }
      }
    }
    if (!paginas.length && foto.texto.trim()) {
      for (const texto of foto.texto.split(/\r?\n/).filter(Boolean)) {
        lineas.push({
          texto,
          confianza: null,
          boundingBox: null,
          imagen,
          altura: 0,
        });
      }
    }
  });
  return lineas;
}

function evidencia<T>(
  valor: T | null,
  linea?: LineaOcr,
  fuente: FuenteEvidencia = 'ocr',
  estado?: EstadoEvidencia,
): EvidenciaCampo<T> {
  return {
    valor,
    texto_original: linea?.texto ?? null,
    fuente: valor === null ? null : fuente,
    confianza: linea?.confianza ?? null,
    estado: estado ?? (valor === null ? 'no_reconocido' : 'pendiente_revision'),
    bounding_box: linea?.boundingBox ?? null,
  };
}

function etiqueta(texto: string, patron: RegExp): string | null {
  const match = texto.match(patron);
  return match?.[1]?.trim() || null;
}

function nombreComercial(lineas: LineaOcr[], catalogos: CatalogosParser) {
  const terminosCatalogo = [
    ...catalogos.principios,
    ...catalogos.formas,
    ...catalogos.presentaciones,
  ].map((item) => normalizar(item.nombre));
  const candidata = [...lineas]
    .filter((linea) => {
      const texto = linea.texto.trim();
      const normalizada = normalizar(texto);
      return (
        /[a-záéíóúñ]{3}/i.test(texto) &&
        texto.length <= 80 &&
        !/\b(?:mg|mcg|g|ml|ui|tabletas?|capsulas?|comprimidos?)\b/i.test(
          texto,
        ) &&
        !/^\d/.test(texto) &&
        !terminosCatalogo.some((termino) => normalizada.includes(termino)) &&
        !/\b(?:registro|invima|laboratorio|composici[oó]n|principios?\s+activos?)\b/i.test(
          texto,
        )
      );
    })
    .sort((a, b) => b.altura - a.altura)[0];
  return evidencia(candidata?.texto.trim() ?? null, candidata);
}

function coincidenciaCatalogo(
  lineas: LineaOcr[],
  catalogos: CatalogoItem[],
): HallazgoCatalogo {
  const lineasDeCatalogo = lineas.filter(
    (linea) =>
      !/\b(?:composici[oó]n|principios?\s+activos?|contiene|cada .* contiene)\b/i.test(
        linea.texto,
      ),
  );
  const encontrados = lineasDeCatalogo.flatMap((linea) =>
    catalogos
      .filter((item) => {
        const nombre = normalizar(item.nombre);
        const texto = normalizar(linea.texto);
        return (
          nombre.length > 1 &&
          new RegExp(`(^|[^a-z0-9])${escaparRegex(nombre)}([^a-z0-9]|$)`).test(
            texto,
          )
        );
      })
      .map((item) => ({ item, linea })),
  );
  const distintos = [...new Set(encontrados.map(({ item }) => item.id))];
  if (distintos.length !== 1) return { valor: null };
  const match = encontrados.find(({ item }) => item.id === distintos[0]);
  return {
    valor: match?.item.nombre ?? null,
    linea: match?.linea,
    fuente: 'catalogo',
  };
}

function sugerirTermino(lineas: LineaOcr[], patron: RegExp): HallazgoCatalogo {
  for (const linea of lineas) {
    if (
      /\b(?:composici[oó]n|principios?\s+activos?|contiene|cada .* contiene)\b/i.test(
        linea.texto,
      )
    ) {
      continue;
    }
    const termino = linea.texto.match(patron)?.[0]?.trim();
    if (termino) return { valor: termino, linea, fuente: 'ocr' };
  }
  return { valor: null };
}

function escaparRegex(texto: string): string {
  return texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function cantidadPresentacion(lineas: LineaOcr[]) {
  for (const linea of lineas) {
    const match = linea.texto.match(
      /\b(\d{1,5})\s*(?:tabletas?|capsulas?|cápsulas?|comprimidos?|unidades?|und|sobres?|ampollas?|ml|mL|g)\b/i,
    );
    if (!match) continue;
    const unidad = /(?:\bml\b|\bmL\b)/i.test(match[0])
      ? 'ml'
      : /\bg\b/i.test(match[0])
        ? 'g'
        : 'und';
    return {
      cantidad: evidencia<number>(Number(match[1]), linea),
      unidad: evidencia<'und' | 'ml' | 'g'>(unidad, linea),
    };
  }
  return {
    cantidad: evidencia<number>(null),
    unidad: evidencia<'und' | 'ml' | 'g'>(null),
  };
}

function parsearConcentracion(texto: string): {
  concentracion: number;
  unidad: (typeof UNIDADES_CONCENTRACION)[number];
} | null {
  const match = texto.match(
    /\b(\d+(?:[.,]\d{1,3})?)\s*(mg\s*\/\s*5\s*ml|mcg|µg|ug|mg|g|ml|mL|ui|%)(?=$|[^a-z])/i,
  );
  if (!match) return null;
  const unidadNormalizada = normalizar(match[2]).replace(/\s*\/\s*/g, '/');
  const unidad: string =
    unidadNormalizada === 'ug' || unidadNormalizada === 'µg'
      ? 'mcg'
      : unidadNormalizada === 'ui'
        ? 'UI'
        : unidadNormalizada === 'ml'
          ? 'ml'
          : unidadNormalizada === 'mg/5ml'
            ? 'mg/5 ml'
            : unidadNormalizada;
  if (!esUnidadConcentracion(unidad)) return null;
  return {
    concentracion: Number(match[1].replace(',', '.')),
    unidad,
  };
}

function esUnidadConcentracion(
  unidad: string,
): unidad is (typeof UNIDADES_CONCENTRACION)[number] {
  return UNIDADES_CONCENTRACION.some((permitida) => permitida === unidad);
}

interface ConcentracionEncontrada {
  indice: number;
  final: number;
  concentracion: number;
  unidad: (typeof UNIDADES_CONCENTRACION)[number];
}

function concentracionesEn(texto: string): ConcentracionEncontrada[] {
  const patron =
    /\b(\d+(?:[.,]\d{1,3})?)\s*(mg\s*\/\s*5\s*ml|mcg|µg|ug|mg|g|ml|mL|ui|%)(?=$|[^a-z])/gi;
  const encontrados: ConcentracionEncontrada[] = [];
  for (const match of texto.matchAll(patron)) {
    const unidad = parsearConcentracion(match[0]);
    if (!unidad || match.index === undefined) continue;
    encontrados.push({
      indice: match.index,
      final: match.index + match[0].length,
      concentracion: unidad.concentracion,
      unidad: unidad.unidad,
    });
  }
  return encontrados;
}

function componenteAntesDeConcentracion(
  segmento: string,
  catalogos: CatalogoItem[],
  esPrimero: boolean,
): { nombre: string; fuente: FuenteEvidencia } | null {
  let texto = segmento.trim();
  if (!esPrimero) {
    texto = texto.replace(/^(?:(?:y|and)\b|\+)\s*/i, '');
  }
  texto = texto
    .replace(/^(?:composici[oó]n|principios?\s+activos?)\s*[:#-]?\s*/i, '')
    .replace(/^(?:cada\s+[^,;]+?\s+)?contiene\b\s*[:#-]?\s*/i, '')
    .replace(/^[\s,:;+]+|[\s,:;+]+$/g, '')
    .trim();
  if (!texto || /\b(?:y|and)\b|[,;+]/i.test(texto)) return null;

  const normalizado = normalizar(texto);
  const coincidencias = catalogos.filter((item) => {
    const nombre = normalizar(item.nombre);
    return (
      nombre.length > 1 &&
      new RegExp(`(^|[^a-z0-9])${escaparRegex(nombre)}([^a-z0-9]|$)`).test(
        normalizado,
      )
    );
  });
  if (coincidencias.length > 1) return null;
  if (coincidencias.length === 1) {
    const nombre = normalizar(coincidencias[0].nombre);
    const restante = normalizado
      .replace(
        new RegExp(`(^|[^a-z0-9])${escaparRegex(nombre)}([^a-z0-9]|$)`),
        ' ',
      )
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
    return restante
      ? null
      : { nombre: coincidencias[0].nombre, fuente: 'catalogo' };
  }

  if (
    texto.length > 120 ||
    texto.length < 3 ||
    /\d/.test(texto) ||
    /^(?:cada|contiene|tableta|comprimido|capsula|excipientes?)$/i.test(texto)
  ) {
    return null;
  }
  return { nombre: texto, fuente: 'ocr' };
}

function principiosActivos(
  lineas: LineaOcr[],
  catalogos: CatalogoItem[],
): EvidenciaCampo<PrincipioExtraido>[] {
  const encontrados = new Map<string, EvidenciaCampo<PrincipioExtraido>>();
  const ambiguos = new Set<string>();
  for (let i = 0; i < lineas.length; i++) {
    const linea = lineas[i];
    const anterior = lineas[i - 1];
    const tieneContexto =
      /\b(?:composici[oó]n|principios?\s+activos?|cada .* contiene|contiene)\b/i.test(
        linea.texto,
      ) ||
      (!!anterior &&
        anterior.imagen === linea.imagen &&
        /\b(?:composici[oó]n|principios?\s+activos?|cada .* contiene|contiene)\b/i.test(
          anterior.texto,
        ));
    if (!tieneContexto) continue;

    const concentraciones = concentracionesEn(linea.texto);
    let inicioSegmento = 0;
    for (const concentracion of concentraciones) {
      const componente = componenteAntesDeConcentracion(
        linea.texto.slice(inicioSegmento, concentracion.indice),
        catalogos,
        inicioSegmento === 0,
      );
      inicioSegmento = concentracion.final;
      if (!componente) continue;

      const valor: PrincipioExtraido = {
        nombre: componente.nombre,
        concentracion: concentracion.concentracion,
        unidad: concentracion.unidad,
      };
      const llave = normalizar(componente.nombre);
      if (ambiguos.has(llave)) continue;
      const previa = encontrados.get(llave);
      if (
        previa?.valor &&
        (previa.valor.concentracion !== valor.concentracion ||
          previa.valor.unidad !== valor.unidad)
      ) {
        encontrados.delete(llave);
        ambiguos.add(llave);
        continue;
      }
      if (!previa) {
        encontrados.set(llave, evidencia(valor, linea, componente.fuente));
      }
    }
  }
  return [...encontrados.values()];
}

function codigoValido(codigo: string): boolean {
  if (!/^(?:\d{8}|\d{12,14})$/.test(codigo)) return false;
  const digitos = codigo.split('').map(Number);
  const control = digitos.pop();
  const suma = digitos
    .reverse()
    .reduce(
      (total, digito, indice) => total + digito * (indice % 2 ? 1 : 3),
      0,
    );
  return control !== undefined && (10 - (suma % 10)) % 10 === control;
}

function registroInvima(lineas: LineaOcr[]) {
  for (const linea of lineas) {
    const valor = etiqueta(
      linea.texto,
      /\b(?:INVIMA|REG(?:ISTRO)?\.?\s*SANITARIO)\b\s*(?:N[°º.]?\s*)?[:#-]?\s*((?:19|20)\d{2}[A-Z]{1,3}-\d{4,8}(?:-R\d{1,2})?)\b/i,
    );
    if (valor) return evidencia(valor.toUpperCase(), linea);
  }
  return evidencia<string>(null);
}

function laboratorio(lineas: LineaOcr[]) {
  for (const linea of lineas) {
    const valor = etiqueta(
      linea.texto,
      /\b(?:laboratorio|fabricado por|fabricante)\b\s*[:-]?\s*(.{2,80})$/i,
    );
    if (valor) return evidencia(valor, linea);
  }
  return evidencia<string>(null);
}

function relacionar(
  campo: EvidenciaCampo<string>,
  catalogos: CatalogoItem[],
): RelacionCatalogo {
  if (!campo.valor) return { coincidencias: [], sugerencia: null };
  const valor = normalizar(campo.valor);
  const coincidencias = catalogos
    .filter((item) => normalizar(item.nombre) === valor)
    .map(({ id, nombre }) => ({ id, nombre }));
  return {
    coincidencias,
    sugerencia: coincidencias.length ? null : campo.valor,
  };
}

export function evidenciaDesdeDatos(
  datos: DatosExtraidos,
  codigoBarras?: string,
): EvidenciaProducto {
  return {
    nombre_comercial: evidencia(datos.nombre_comercial),
    forma_farmaceutica: evidencia(datos.forma_farmaceutica),
    presentacion: evidencia(datos.presentacion),
    contenido: evidencia(datos.contenido),
    contenido_unidad: evidencia(datos.contenido_unidad),
    principios_activos: datos.principios_activos.map((principio) =>
      evidencia(principio),
    ),
    laboratorio: evidencia(datos.laboratorio),
    registro_invima: evidencia(datos.registro_invima),
    ean: codigoBarras
      ? {
          valor: datos.ean,
          texto_original: codigoBarras,
          fuente: 'codigo_barras',
          confianza: null,
          estado: 'pendiente_revision',
          bounding_box: null,
        }
      : evidencia(datos.ean),
  };
}

export function interpretarProducto(
  fotos: OcrResultadoFoto[],
  catalogos: CatalogosParser,
  codigoBarras?: string,
): ResultadoInterpretacion {
  const lineas = extraerLineas(fotos);
  const nombre = nombreComercial(lineas, catalogos);
  const formaExacta = coincidenciaCatalogo(lineas, catalogos.formas);
  const forma =
    formaExacta.valor === null
      ? (() => {
          const sugerencia = sugerirTermino(
            lineas,
            /\b(?:tabletas?|c[aá]psulas?|comprimidos?|jarabes?|suspensi[oó]n(?:es)?|soluci[oó]n(?:es)?|gotas?|cremas?|geles?|pomadas?|ung[uü]entos?|[oó]vulos?|supositorios?|inyectables?|polvos?|sprays?|aerosoles?|parches?)\b/i,
          );
          return sugerencia.valor ? sugerencia : formaExacta;
        })()
      : formaExacta;
  const presentacionExacta = coincidenciaCatalogo(
    lineas,
    catalogos.presentaciones,
  );
  const presentacion =
    presentacionExacta.valor === null
      ? (() => {
          const sugerencia = sugerirTermino(
            lineas,
            /\b(?:cajas?|estuches?|bl[ií]ster(?:es)?|frascos?|potes?|bolsas?|tubos?|sobres?|ampollas?|envases?|packs?)\b/i,
          );
          return sugerencia.valor ? sugerencia : presentacionExacta;
        })()
      : presentacionExacta;
  const contenido = cantidadPresentacion(lineas);
  const principios = principiosActivos(lineas, catalogos.principios);
  const laboratorioCampo = laboratorio(lineas);
  const registro = registroInvima(lineas);
  const codigoOcr = lineas
    .map((linea) => {
      const texto = linea.texto.trim();
      const etiquetado = texto.match(
        /\b(?:EAN|GTIN)(?:-?(?:8|12|13|14))?\b\s*[:#]?\s*([\d\s]{8,20})/i,
      )?.[1];
      const soloDigitos = /^[\d\s]+$/.test(texto) ? texto : null;
      const codigo = (etiquetado ?? soloDigitos)?.replace(/\D/g, '');
      return codigo ? { codigo, linea } : null;
    })
    .filter(
      (candidato): candidato is { codigo: string; linea: LineaOcr } =>
        !!candidato && codigoValido(candidato.codigo),
    );
  const codigosDistintos = [...new Set(codigoOcr.map(({ codigo }) => codigo))];
  const codigoDetectado =
    codigoBarras && /^\d{8,14}$/.test(codigoBarras)
      ? { codigo: codigoBarras, linea: undefined }
      : codigosDistintos.length === 1
        ? codigoOcr.find(({ codigo }) => codigo === codigosDistintos[0])
        : undefined;
  const ean = evidencia(
    codigoDetectado?.codigo ?? null,
    codigoDetectado?.linea,
    codigoBarras && codigoDetectado ? 'codigo_barras' : 'ocr',
  );
  const principiosValores = principios
    .map((item) => item.valor)
    .filter((item): item is PrincipioExtraido => item !== null);
  const datos: DatosExtraidos = {
    nombre_comercial: nombre.valor,
    forma_farmaceutica: forma.valor,
    presentacion: presentacion.valor,
    contenido: contenido.cantidad.valor,
    contenido_unidad: contenido.unidad.valor,
    principios_activos: principiosValores,
    laboratorio: laboratorioCampo.valor,
    registro_invima: registro.valor,
    ean: ean.valor,
  };
  return {
    datos,
    evidencia: {
      nombre_comercial: nombre,
      forma_farmaceutica: evidencia(
        forma.valor,
        forma.linea,
        forma.fuente ?? 'ocr',
      ),
      presentacion: evidencia(
        presentacion.valor,
        presentacion.linea,
        presentacion.fuente ?? 'ocr',
      ),
      contenido: contenido.cantidad,
      contenido_unidad: contenido.unidad,
      principios_activos: principios,
      laboratorio: laboratorioCampo,
      registro_invima: registro,
      ean,
    },
    relaciones_catalogo: {
      forma_farmaceutica: relacionar(
        evidencia(forma.valor, forma.linea, forma.fuente ?? 'ocr'),
        catalogos.formas,
      ),
      presentacion: relacionar(
        evidencia(
          presentacion.valor,
          presentacion.linea,
          presentacion.fuente ?? 'ocr',
        ),
        catalogos.presentaciones,
      ),
      principios_activos: principiosValores.map((principio) =>
        relacionar(evidencia(principio.nombre), catalogos.principios),
      ),
    },
  };
}
