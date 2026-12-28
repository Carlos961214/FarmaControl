import { Encabezado, Tarjeta } from '../components/diseno'
import { limpiarDiagnostico, useDiagnostico } from '../utils/diagnostico'

const color = (ms: number, malo: number) => (ms >= malo ? 'var(--ba)' : ms >= malo / 2 ? 'var(--wa)' : 'var(--ok)')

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
    <div className="d-pila">
      <Encabezado titulo="Diagnóstico de velocidad" bajada="Aparecen solo las acciones lentas." />
      <p className="d-gris solo-movil" style={{ margin: 0 }}>Aparecen solo las acciones lentas.</p>
      <div className="d-campos d-diag">
        <Tarjeta titulo="Este teléfono">
          <dl className="d-datos">{equipo.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        </Tarjeta>
        <Tarjeta titulo="Llamadas al servidor">
          {d.llamadas.length === 0 ? <p className="d-gris">Aún no hay llamadas. Guarda o recarga algo.</p> : (
            <dl className="d-datos">
              {d.llamadas.slice(0, 20).map((c, i) => (
                <div key={i}><dt>{c.metodo} {c.ruta}{c.estado >= 400 ? ` · ${c.estado}` : ''}</dt><dd style={{ color: color(c.ms, 1500) }}>{c.ms} ms{c.kb ? `, ${c.kb} KB` : ''}</dd></div>
              ))}
            </dl>
          )}
          <p className="d-gris" style={{ margin: 0 }}>Más de 1.500 ms se considera lento.</p>
        </Tarjeta>
        <Tarjeta titulo="Al abrir la app">
          {Object.keys(d.arranque).length === 0 ? <p className="d-gris">Sin datos todavía.</p> : (
            <dl className="d-datos">{Object.entries(d.arranque).map(([k, v]) => <div key={k}><dt>{k}</dt><dd style={{ color: color(v, 2500) }}>{v} ms</dd></div>)}</dl>
          )}
        </Tarjeta>
        <Tarjeta titulo="Toques lentos (más de 64 ms)">
          {d.interacciones.length === 0 ? <p className="d-gris">Ninguno por ahora.</p> : (
            <dl className="d-datos">
              {d.interacciones.slice(0, 20).map((i, k) => (
                <div key={k}><dt>{i.ruta} · {i.objetivo}<small>espera {i.espera}, código {i.proceso}, dibujo {i.dibujo}</small></dt><dd style={{ color: color(i.total, 200) }}>{i.total} ms</dd></div>
              ))}
            </dl>
          )}
        </Tarjeta>
        <Tarjeta titulo="Cuadros congelados (más de 80 ms)">
          {d.cuadros.length === 0 ? <p className="d-gris">Ninguno por ahora.</p> : (
            <dl className="d-datos">
              {d.cuadros.slice(0, 15).map((c, k) => (
                <div key={k}><dt>{c.ruta}{c.scripts.map((x, j) => <small key={j}>{x.origen} · {x.funcion} · {x.ms} ms{x.tipo ? ` (${x.tipo.slice(0, 40)})` : ''}</small>)}</dt><dd style={{ color: color(c.duracion, 200) }}>{c.duracion} ms</dd></div>
              ))}
            </dl>
          )}
        </Tarjeta>
      </div>
      <div className="d-fila">
        <button type="button" className="d-bt p" onClick={resumen}>Copiar resumen</button>
        <button type="button" className="d-bt" onClick={limpiarDiagnostico}>Limpiar</button>
      </div>
    </div>
  )
}
