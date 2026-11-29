import type {
  CatalogoItem,
  DatosExtraidos,
  PrincipioExtraido,
  RelacionCatalogo,
} from './box-vision.service';

export interface EvidenciaCampo<T> {
  valor: T | null;
  texto_original: string | null;
  fuente: 'ocr' | 'codigo_barras' | 'catalogo' | null;
  confianza: number | null;
  estado: 'leido' | 'pendiente_revision' | 'verificado' | 'no_reconocido';
  bounding_box: { x?: number | null; y?: number | null }[] | null;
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

const MAX_EVIDENCIA_CHARS = 80;

function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('es')
    .replace(/\s+/g, ' ')
    .trim();
}

function evidencia<T>(
  valor: T | null,
  textoOriginal: string | null = null,
  fuente: 'ocr' | 'codigo_barras' = 'ocr',
): EvidenciaCampo<T> {
  return {
    valor,
    texto_original:
      valor === null || textoOriginal === null
        ? null
        : textoOriginal
            .trim()
            .replace(/\s+/g, ' ')
            .slice(0, MAX_EVIDENCIA_CHARS),
    fuente: valor === null ? null : fuente,
    confianza: null,
    estado: valor === null ? 'no_reconocido' : 'pendiente_revision',
    bounding_box: null,
  };
}

function coincideEnTexto(valor: string | null, texto: string): valor is string {
  return !!valor && normalizar(texto).includes(normalizar(valor));
}

function lineaConTexto(texto: string, valor: string): string {
  const linea = texto
    .split(/\r?\n/)
    .find((linea) => coincideEnTexto(valor, linea))
    ?.trim();
  if (!linea || linea.length <= MAX_EVIDENCIA_CHARS) return linea ?? valor;

  const indice = linea
    .toLocaleLowerCase('es')
    .indexOf(valor.toLocaleLowerCase('es'));
  if (indice < 0) return valor;
  const inicio = Math.max(
    0,
    Math.min(
      indice - Math.floor((MAX_EVIDENCIA_CHARS - valor.length) / 2),
      linea.length - MAX_EVIDENCIA_CHARS,
    ),
  );
  return linea.slice(inicio, inicio + MAX_EVIDENCIA_CHARS);
}

function nombreComercialValido(
  valor: string | null,
  transcripcion: string,
): string | null {
  if (!coincideEnTexto(valor, transcripcion)) return null;
  if (/^(?:via\s+)?oral$/.test(normalizar(valor))) return null;
  return valor;
}

function registroInvimaValido(
  valor: string | null,
  transcripcion: string,
): string | null {
  if (
    !valor ||
    !/^(?:INVIMA\s+)?(?:19|20)\d{2}[A-Z]{1,3}-\d{4,8}(?:-R\d{1,2})?$/i.test(
      valor,
    ) ||
    !coincideEnTexto(valor, transcripcion)
  ) {
    return null;
  }
  return valor;
}

function escaparRegex(texto: string): string {
  return texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function laboratorioValido(
  valor: string | null,
  transcripcion: string,
): string | null {
  if (!coincideEnTexto(valor, transcripcion)) return null;
  const textoNormalizado = normalizar(transcripcion);
  if (/\b(?:importador|importado por)\b/.test(textoNormalizado)) {
    const fabricante = new RegExp(
      `\\b(?:fabricado por|fabricante|titular(?: del registro)?|elaborado por|laboratorio)\\s*[:\\-]?\\s*${escaparRegex(normalizar(valor))}(?=$|[^a-z0-9])`,
    );
    if (!fabricante.test(textoNormalizado)) return null;
  }
  return valor;
}

function coincidenciaCantidad(
  cantidad: number | null,
  unidad: DatosExtraidos['contenido_unidad'],
  transcripcion: string,
): string | null {
  if (cantidad === null || unidad === null) return null;
  const unidades: Record<
    NonNullable<DatosExtraidos['contenido_unidad']>,
    string
  > = {
    und: '(?:tabletas?|comprimidos?|capsulas?|unidades?|und)',
    ml: 'ml',
    g: 'g',
  };
  const patron = new RegExp(
    `((?:^|[^0-9])${cantidad}\\s*${unidades[unidad]}(?=$|[^a-z]))`,
    'i',
  );
  for (const linea of transcripcion.split(/\r?\n/)) {
    const coincidencia = normalizar(linea).match(patron);
    if (coincidencia) return coincidencia[1].trim();
  }
  return null;
}

function normalizarUnidadConcentracion(unidad: string): string {
  return normalizar(unidad)
    .replace(/[µμ]g|ug/g, 'mcg')
    .replace(/\s*\/\s*/g, '/');
}

function fragmentoConcentracion(
  nombre: string,
  concentracion: number | null,
  unidad: PrincipioExtraido['unidad'],
  transcripcion: string,
): string | null {
  if (concentracion === null || unidad === null) return null;
  const cantidad = String(concentracion).replace('.', '[.,]');
  const unidadNormalizada = escaparRegex(normalizarUnidadConcentracion(unidad));
  const patron = new RegExp(
    `(?:^|[^0-9])${cantidad}\\s*${unidadNormalizada}(?=$|[^a-z])`,
    'i',
  );
  const coincidencia = transcripcion
    .split(/\r?\n/)
    .find(
      (linea) =>
        coincideEnTexto(nombre, linea) &&
        patron.test(normalizarUnidadConcentracion(linea)),
    );
  return coincidencia?.trim() ?? null;
}

export function codigoValido(codigo: string): boolean {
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

function eanValido(valor: string | null, transcripcion: string): string | null {
  if (!valor || !codigoValido(valor)) return null;
  const textoSinEspacios = transcripcion.replace(/\s/g, '');
  return textoSinEspacios.includes(valor) ? valor : null;
}

function relacionar(
  valor: string | null,
  catalogos: CatalogoItem[],
): RelacionCatalogo {
  if (!valor) return { coincidencias: [], sugerencia: null };
  const normalizarCatalogo = (texto: string) => {
    const normalizado = normalizar(texto);
    const plurales: Record<string, string> = {
      tabletas: 'tableta',
      capsulas: 'capsula',
      comprimidos: 'comprimido',
      'comprimidos recubiertos': 'comprimido recubierto',
      jarabes: 'jarabe',
      suspensiones: 'suspension',
      soluciones: 'solucion',
      cremas: 'crema',
      geles: 'gel',
      pomadas: 'pomada',
      inyectables: 'inyectable',
      polvos: 'polvo',
      parches: 'parche',
    };
    return plurales[normalizado] ?? normalizado;
  };
  const coincidencias = catalogos
    .filter(
      (item) => normalizarCatalogo(item.nombre) === normalizarCatalogo(valor),
    )
    .map(({ id, nombre }) => ({ id, nombre }));
  return {
    coincidencias,
    sugerencia: coincidencias.length ? null : valor,
  };
}

export function interpretarProducto(
  transcripcion: string,
  respuesta: DatosExtraidos,
  catalogos: CatalogosParser,
  codigoBarras?: string,
): ResultadoInterpretacion {
  const nombre = nombreComercialValido(
    respuesta.nombre_comercial,
    transcripcion,
  );
  const forma = coincideEnTexto(respuesta.forma_farmaceutica, transcripcion)
    ? respuesta.forma_farmaceutica
    : null;
  const presentacion = coincideEnTexto(respuesta.presentacion, transcripcion)
    ? respuesta.presentacion
    : null;
  const coincidenciaContenido = coincidenciaCantidad(
    respuesta.contenido,
    respuesta.contenido_unidad,
    transcripcion,
  );
  const contenido = coincidenciaContenido ? respuesta.contenido : null;
  const contenidoUnidad = coincidenciaContenido
    ? respuesta.contenido_unidad
    : null;
  const laboratorio = laboratorioValido(respuesta.laboratorio, transcripcion);
  const registroInvima = registroInvimaValido(
    respuesta.registro_invima,
    transcripcion,
  );
  const ean = codigoBarras
    ? codigoValido(codigoBarras)
      ? codigoBarras
      : null
    : eanValido(respuesta.ean, transcripcion);

  const principiosReconocidos = new Map<
    string,
    {
      valor: PrincipioExtraido;
      evidencia: EvidenciaProducto['principios_activos'][number];
      indice: number;
    }
  >();
  const principiosNoReconocidos: {
    evidencia: EvidenciaProducto['principios_activos'][number];
    indice: number;
  }[] = [];
  const ambiguos = new Set<string>();

  for (const [indice, principio] of respuesta.principios_activos.entries()) {
    const nombrePrincipio = coincideEnTexto(principio.nombre, transcripcion)
      ? principio.nombre
      : null;
    if (!nombrePrincipio) {
      principiosNoReconocidos.push({
        evidencia: evidencia<PrincipioExtraido>(null),
        indice,
      });
      continue;
    }

    const textoConcentracion = fragmentoConcentracion(
      nombrePrincipio,
      principio.concentracion,
      principio.unidad,
      transcripcion,
    );
    const valor: PrincipioExtraido = {
      nombre: nombrePrincipio,
      concentracion: textoConcentracion ? principio.concentracion : null,
      unidad: textoConcentracion ? principio.unidad : null,
    };
    const clave = normalizar(nombrePrincipio);
    const previo = principiosReconocidos.get(clave);
    if (
      previo &&
      (previo.valor.concentracion !== valor.concentracion ||
        previo.valor.unidad !== valor.unidad)
    ) {
      principiosReconocidos.delete(clave);
      ambiguos.add(clave);
      principiosNoReconocidos.push({
        evidencia: evidencia<PrincipioExtraido>(null),
        indice,
      });
      continue;
    }
    if (ambiguos.has(clave) || previo) continue;

    principiosReconocidos.set(clave, {
      valor,
      evidencia: evidencia(
        valor,
        lineaConTexto(transcripcion, nombrePrincipio),
      ),
      indice,
    });
  }

  const principios = [...principiosReconocidos.values()]
    .sort((a, b) => a.indice - b.indice)
    .map(({ valor }) => valor);
  const evidenciaPrincipios = [
    ...principiosReconocidos.values(),
    ...principiosNoReconocidos,
  ]
    .sort((a, b) => a.indice - b.indice)
    .map(({ evidencia: evidenciaPrincipio }) => evidenciaPrincipio);

  const datos: DatosExtraidos = {
    nombre_comercial: nombre,
    forma_farmaceutica: forma,
    presentacion,
    contenido,
    contenido_unidad: contenidoUnidad,
    principios_activos: principios,
    laboratorio,
    registro_invima: registroInvima,
    ean,
  };

  return {
    datos,
    evidencia: {
      nombre_comercial: evidencia(
        nombre,
        nombre ? lineaConTexto(transcripcion, nombre) : null,
      ),
      forma_farmaceutica: evidencia(
        forma,
        forma ? lineaConTexto(transcripcion, forma) : null,
      ),
      presentacion: evidencia(
        presentacion,
        presentacion ? lineaConTexto(transcripcion, presentacion) : null,
      ),
      contenido: evidencia(contenido, coincidenciaContenido),
      contenido_unidad: evidencia(contenidoUnidad, coincidenciaContenido),
      principios_activos: evidenciaPrincipios,
      laboratorio: evidencia(
        laboratorio,
        laboratorio ? lineaConTexto(transcripcion, laboratorio) : null,
      ),
      registro_invima: evidencia(
        registroInvima,
        registroInvima ? lineaConTexto(transcripcion, registroInvima) : null,
      ),
      ean: ean
        ? {
            ...evidencia(
              ean,
              codigoBarras ?? lineaConTexto(transcripcion, ean),
            ),
            fuente: codigoBarras ? 'codigo_barras' : 'ocr',
          }
        : evidencia<string>(null),
    },
    relaciones_catalogo: {
      forma_farmaceutica: relacionar(forma, catalogos.formas),
      presentacion: relacionar(presentacion, catalogos.presentaciones),
      principios_activos: principios.map((principio) =>
        relacionar(principio.nombre, catalogos.principios),
      ),
    },
  };
}
