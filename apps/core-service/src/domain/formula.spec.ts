import { validarFormula } from './formula';

const libre = { nombre_comercial: 'Acetaminofén' };
const receta = { nombre_comercial: 'Amoxicilina', requiere_formula: true };
const control = {
  nombre_comercial: 'Clonazepam',
  requiere_formula: true,
  control_especial: true,
};
const completa = {
  numero: 'F-123',
  fechaFormula: '2026-12-01',
  pacienteNombre: 'Paciente Prueba',
  pacienteDocumento: '1000',
  medicoNombre: 'Médico Prueba',
  medicoRegistro: 'RM-55',
};
const HOY = '2026-12-04';

describe('validarFormula', () => {
  it('sin productos con fórmula no guarda nada', () => {
    expect(validarFormula([libre], undefined, HOY)).toBeNull();
  });

  it('venta bajo fórmula exige confirmar que se vio', () => {
    expect(() => validarFormula([libre, receta], undefined, HOY)).toThrow(
      expect.objectContaining({ codigo: 'FORMULA_REQUERIDA' }),
    );
    expect(() => validarFormula([receta], {}, HOY)).toThrow(
      expect.objectContaining({ codigo: 'FORMULA_NO_VERIFICADA' }),
    );
    expect(validarFormula([receta], { verificada: true }, HOY)).toMatchObject({
      tipo: 'ordinaria',
      numero: null,
    });
  });

  it('control especial exige todos los datos', () => {
    expect(() =>
      validarFormula([control], { ...completa, medicoRegistro: ' ' }, HOY),
    ).toThrow(
      expect.objectContaining({
        codigo: 'FORMULA_INCOMPLETA',
        response: expect.objectContaining({
          mensaje: expect.stringContaining('registro profesional'),
        }),
      }),
    );
    expect(validarFormula([receta, control], completa, HOY)).toEqual({
      tipo: 'control_especial',
      numero: 'F-123',
      fecha_formula: '2026-12-01',
      paciente_nombre: 'Paciente Prueba',
      paciente_documento: '1000',
      medico_nombre: 'Médico Prueba',
      medico_registro: 'RM-55',
    });
  });

  it('rechaza fechas inválidas o futuras', () => {
    expect(() =>
      validarFormula(
        [control],
        { ...completa, fechaFormula: '2026-13-40' },
        HOY,
      ),
    ).toThrow(expect.objectContaining({ codigo: 'FORMULA_FECHA_INVALIDA' }));
    expect(() =>
      validarFormula(
        [control],
        { ...completa, fechaFormula: '2026-12-05' },
        HOY,
      ),
    ).toThrow(expect.objectContaining({ codigo: 'FORMULA_FECHA_FUTURA' }));
  });

  it('limpia espacios y recorta textos largos', () => {
    const f = validarFormula(
      [control],
      {
        ...completa,
        pacienteNombre: '  Ana   María ',
        numero: 'x'.repeat(200),
      },
      HOY,
    );
    expect(f?.paciente_nombre).toBe('Ana María');
    expect(f?.numero).toHaveLength(60);
  });
});
