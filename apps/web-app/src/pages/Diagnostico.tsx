import { limpiarDiagnostico, useDiagnostico } from '../utils/diagnostico'

const caja: React.CSSProperties = { overflow: 'hidden', maxWidth: '100%', background: 'var(--sf, #fff)', border: '1px solid var(--bd, #E4E2DA)', borderRadius: 14, padding: '12px 14px', marginBottom: 12 }
const th: React.CSSProperties = { textAlign: 'left', fontWeight: 600, fontSize: 11, color: 'var(--mu)', padding: '4px 6px 4px 0' }
const td: React.CSSProperties = { whiteSpace: 'normal', fontSize: 12.5, padding: '5px 6px 5px 0', verticalAlign: 'top', fontVariantNumeric: 'tabular-nums', overflowWrap: 'anywhere' }
// Tablas que nunca ensanchan la página: antes una fila larga hacía que el navegador alejara toda la vista
const tabla: React.CSSProperties = { width: '100%', marginTop: 6, tableLayout: 'fixed' }
const color = (ms: number, malo: number) => (ms >= malo ? 'var(--ba, #B3261E)' : ms >= malo / 2 ? 'var(--wa, #8F5B00)' : 'var(--ok, #17703F)')

export default function Diagnostico() {
  const d = useDiagnostico()
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { effectiveType?: string; rtt?: number; downlink?: number; saveData?: boolean } }
  const equipo = [
    ['Procesador', `${nav.hardwareConcurrency ?? '?'} núcleos`],
    ['Memoria', nav.deviceMemory ? `${nav.deviceMemory} GB` : '?'],
    ['Red', nav.connection ? `${nav.connection.effectiveType ?? '?'} · ${nav.connection.rtt ?? '?'} ms · ${nav.connection.downlink ?? '?'} Mbps${nav.connection.saveData ? ' · ahorro de datos' : ''}` : '?'],
    ['Pantalla', `${screen.width}×${screen.height} @${window.devicePixelRatio}x`],
    ['Navegador', (/(Chrome|Firefox|Safari|Edg)\/[\d.]+/.exec(navigator.userAgent) ?? ['?'])[0]],
    ['Instalada', window.matchMedia('(display-mode: standalone)').matches ? 'sí (app)' : 'no (navegador)'],
  ]
  const resumen = () => {
    const l = [
      'DIAGNÓSTICO FarmaControl', ...equipo.map(([k, v]) => `${k}: ${v}`),
      'ARRANQUE: ' + Object.entries(d.arranque).map(([k, v]) => `${k} ${v}ms`).join(' · '),
      'LLAMADAS: ' + d.llamadas.slice(0, 15).map((c) => `${c.metodo} ${c.ruta} ${c.ms}ms (${c.estado}, ${c.kb}KB)`).join(' | '),
      'INTERACCIONES LENTAS: ' + d.interacciones.slice(0, 15).map((i) => `${i.tipo} ${i.objetivo} ${i.total}ms [espera ${i.espera}, código ${i.proceso}, dibujo ${i.dibujo}] en ${i.ruta}`).join(' | '),
      'CUADROS LARGOS: ' + d.cuadros.slice(0, 12).map((c) => `${c.duracion}ms en ${c.ruta}: ${c.scripts.map((s) => `${s.origen}/${s.funcion} ${s.ms}ms`).join(', ')}`).join(' | '),
    ]
    void navigator.clipboard?.writeText(l.join('\n'))
  }
  return (
    <div style={{ padding: '4px 2px 24px' }}>
      <h1 className="t-barra" style={{ marginBottom: 4 }}>Diagnóstico de velocidad</h1>
      <p style={{ color: 'var(--mu)', fontSize: 13.5, margin: '0 0 14px' }}>Usa la app con normalidad (abre pantallas, desplázate, guarda algo) y vuelve aquí. Aparecen solo las acciones lentas. Toca «Copiar» y pégalo en el chat.</p>
      <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
        <button type="button" className="b p" onClick={resumen}>Copiar resumen</button>
        <button type="button" className="b g" onClick={limpiarDiagnostico}>Limpiar</button>
      </div>

      <div style={caja}>
        <b style={{ fontSize: 13 }}>Este teléfono</b>
        <table style={tabla}><tbody>{equipo.map(([k, v]) => <tr key={k}><td style={{ ...td, color: 'var(--mu)', width: 96 }}>{k}</td><td style={td}>{v}</td></tr>)}</tbody></table>
      </div>

      <div style={caja}>
        <b style={{ fontSize: 13 }}>Al abrir la app</b>
        <table style={tabla}><tbody>
          {Object.entries(d.arranque).map(([k, v]) => <tr key={k}><td style={{ ...td, color: 'var(--mu)' }}>{k}</td><td style={{ ...td, color: color(v, 2500), fontWeight: 600 }}>{v} ms</td></tr>)}
          {Object.keys(d.arranque).length === 0 && <tr><td style={td}>Sin datos todavía.</td></tr>}
        </tbody></table>
      </div>

      <div style={caja}>
        <b style={{ fontSize: 13 }}>Llamadas al servidor</b>
        <table style={tabla}>
          <thead><tr><th style={th}>Qué</th><th style={th}>Tiempo</th><th style={th}>Tamaño</th></tr></thead>
          <tbody>
            {d.llamadas.slice(0, 20).map((c, i) => (
              <tr key={i}><td style={td}>{c.metodo} {c.ruta}{c.estado >= 400 ? ` · ${c.estado}` : ''}</td><td style={{ ...td, color: color(c.ms, 1500), fontWeight: 600 }}>{c.ms} ms</td><td style={td}>{c.kb ? `${c.kb} KB` : '—'}</td></tr>
            ))}
            {d.llamadas.length === 0 && <tr><td style={td} colSpan={3}>Aún no hay llamadas. Guarda o recarga algo.</td></tr>}
          </tbody>
        </table>
      </div>

      <div style={caja}>
        <b style={{ fontSize: 13 }}>Toques que tardaron en responder (más de 64 ms)</b>
        <table style={tabla}>
          <thead><tr><th style={th}>Dónde</th><th style={th}>Total</th><th style={th}>Espera · código · dibujo</th></tr></thead>
          <tbody>
            {d.interacciones.slice(0, 20).map((i, k) => (
              <tr key={k}><td style={td}>{i.ruta} · {i.objetivo}</td><td style={{ ...td, color: color(i.total, 200), fontWeight: 600 }}>{i.total} ms</td><td style={td}>{i.espera} · {i.proceso} · {i.dibujo}</td></tr>
            ))}
            {d.interacciones.length === 0 && <tr><td style={td} colSpan={3}>Ninguno por ahora.</td></tr>}
          </tbody>
        </table>
      </div>

      <div style={caja}>
        <b style={{ fontSize: 13 }}>Cuadros que se congelaron (más de 80 ms)</b>
        {d.cuadros.slice(0, 15).map((c, k) => (
          <div key={k} style={{ ...td, borderTop: k ? '1px solid var(--bd, #E4E2DA)' : undefined, marginTop: k ? 6 : 6, paddingTop: k ? 6 : 0 }}>
            <b style={{ color: color(c.duracion, 200) }}>{c.duracion} ms</b> en {c.ruta}{c.scripts.map((s, j) => <div key={j} style={{ color: 'var(--mu)' }}>↳ {s.origen} · {s.funcion} · {s.ms} ms {s.tipo && `(${s.tipo.slice(0, 40)})`}</div>)}
          </div>
        ))}
        {d.cuadros.length === 0 && <div style={{ ...td, marginTop: 6 }}>Ninguno por ahora.</div>}
      </div>
    </div>
  )
}
