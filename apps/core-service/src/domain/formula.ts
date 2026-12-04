import { ApiError } from '../common/api-error';
import { hoyISO } from '../common/fechas';

/** Datos de la fórmula médica que llegan con la venta. */
export interface FormulaInput {
  /** El vendedor confirmó que vio la fórmula (obligatorio en venta bajo fórmula). */
  verificada?: boolean;
  numero?: string;
  fechaFormula?: string;
  pacienteNombre?: string;
  pacienteDocumento?: string;
  medicoNombre?: string;
  medicoRegistro?: string;
}

export interface FormulaFila {
  tipo: 'ordinaria' | 'control_especial';
  numero: string | null;
  fecha_formula: string | null;
  paciente_nombre: string | null;
  paciente_documento: string | null;
  medico_nombre: string | null;
  medico_registro: string | null;
}

interface ProductoConMarcas {
  nombre_comercial: string;
  requiere_formula?: boolean;
  control_especial?: boolean;
}

const texto = (v: unknown, max = 120): string | null => {
  if (typeof v !== 'string') return null;
  const limpio = v.trim().replace(/\s+/g, ' ');
  return limpio ? limpio.slice(0, max) : null;
};

/**
 * Decide si la venta necesita fórmula y la valida.
 * - Control especial: todos los datos (número, fecha, paciente, documento, médico y registro).
 * - Venta bajo fórmula: basta confirmar que se verificó; los datos son opcionales.
 * Devuelve la fila a guardar, o null si ningún producto la exige.
 */
export function validarFormula(
  productos: ProductoConMarcas[],
  formula: FormulaInput | null | undefined,
  hoy = hoyISO(),
): FormulaFila | null {
  const control = productos.filter((p) => p.control_especial);
  const conFormula = productos.filter(
    (p) => p.requiere_formula || p.control_especial,
  );
  if (!conFormula.length) return null;

  const nombres = (ps: ProductoConMarcas[]) =>
    ps.map((p) => p.nombre_comercial).join(', ');

  if (!formula || typeof formula !== 'object') {
    throw new ApiError(
      422,
      'FORMULA_REQUERIDA',
      `${nombres(conFormula)} se vende${conFormula.length > 1 ? 'n' : ''} con fórmula médica. Registra la fórmula para cobrar.`,
    );
  }

  const fila: FormulaFila = {
    tipo: control.length ? 'control_especial' : 'ordinaria',
    numero: texto(formula.numero, 60),
    fecha_formula: null,
    paciente_nombre: texto(formula.pacienteNombre),
    paciente_documento: texto(formula.pacienteDocumento, 30),
    medico_nombre: texto(formula.medicoNombre),
    medico_registro: texto(formula.medicoRegistro, 40),
  };

  const fecha = texto(formula.fechaFormula, 10);
  if (fecha) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || Number.isNaN(Date.parse(fecha))) {
      throw new ApiError(
        422,
        'FORMULA_FECHA_INVALIDA',
        'La fecha de la fórmula no es válida.',
      );
    }
    if (fecha > hoy) {
      throw new ApiError(
        422,
        'FORMULA_FECHA_FUTURA',
        'La fecha de la fórmula no puede ser posterior a hoy.',
      );
    }
    fila.fecha_formula = fecha;
  }

  if (control.length) {
    const faltan = (
      [
        ['número de fórmula', fila.numero],
        ['fecha de la fórmula', fila.fecha_formula],
        ['nombre del paciente', fila.paciente_nombre],
        ['documento del paciente', fila.paciente_documento],
        ['nombre del médico', fila.medico_nombre],
        ['registro profesional del médico', fila.medico_registro],
      ] as const
    )
      .filter(([, v]) => !v)
      .map(([n]) => n);
    if (faltan.length) {
      throw new ApiError(
        422,
        'FORMULA_INCOMPLETA',
        `${nombres(control)} es de control especial. Falta: ${faltan.join(', ')}.`,
      );
    }
    return fila;
  }

  if (formula.verificada !== true) {
    throw new ApiError(
      422,
      'FORMULA_NO_VERIFICADA',
      `Confirma que verificaste la fórmula médica de ${nombres(conFormula)}.`,
    );
  }
  return fila;
}
