// Escala única de letra para el celular. Se aplica al compilar: a cada regla con un tamaño en px
// se le agrega su equivalente para pantallas angostas, así las hojas de estilo no hay que tocarlas
// y el computador y lo que se imprime quedan igual.
import type { AtRule, Declaration, Plugin, Rule } from 'postcss'

/** [hasta este tamaño original, tamaño en el celular] */
const ESCALA: [number, number][] = [
  [10.99, 11], // mínimo legible
  [12, 11.5], // notas
  [13.5, 12.5], // secundario
  [16, 14], // texto
  [19, 15.5], // subtítulos
  [23, 18], // títulos
  [30, 21], // título grande
  [44, 28], // cifras
]

/** Por encima de 44 px son cifras decorativas: no se tocan. */
export const tamanoCelular = (px: number) => (px <= 0 ? px : (ESCALA.find(([hasta]) => px <= hasta)?.[1] ?? px))

const PX = /(\d*\.?\d+)px/

const enCelular = (d: Declaration) => {
  if (d.prop !== 'font-size' && d.prop !== 'font') return null
  // En `font:` el primer px es el tamaño (lo que sigue a «/» es el interlineado)
  const m = PX.exec(d.value)
  if (!m || (d.prop === 'font-size' && m[0] !== d.value.trim())) return null
  const nuevo = tamanoCelular(Number(m[1]))
  return nuevo === Number(m[1]) ? null : d.clone({ value: d.value.replace(PX, `${nuevo}px`) })
}

/** Fuera quedan fotogramas, tipografías y lo que es solo para imprimir */
const seAplica = (r: Rule) => {
  for (let p = r.parent; p && p.type !== 'root'; p = p.parent as typeof p) {
    const a = p as AtRule
    if (a.type === 'atrule' && (/keyframes|font-face|page/.test(a.name) || /\bprint\b/.test(a.params))) return false
  }
  return true
}

export const escalaLetra: Plugin = {
  postcssPlugin: 'farmacontrol-escala-letra',
  Once(root, { AtRule: nuevaAt, Rule: nuevaRegla }) {
    const reglas: Rule[] = []
    root.walkRules((r) => { if (seAplica(r)) reglas.push(r) })
    for (const r of reglas) {
      // Si la regla repite el tamaño, cuenta la última declaración, igual que en el navegador
      const cambios = r.nodes.filter((n): n is Declaration => n.type === 'decl' && (n.prop === 'font' || n.prop === 'font-size')).map(enCelular)
      if (!cambios.some(Boolean)) continue
      const regla = new nuevaRegla({ selector: r.selector })
      regla.append(...cambios.filter((c) => c !== null))
      const media = new nuevaAt({ name: 'media', params: 'screen and (max-width: 900px)' })
      media.append(regla)
      r.after(media)
    }
  },
}
