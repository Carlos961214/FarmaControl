// Iconos tomados tal cual de los mockups: trazo de 1.6, extremos redondeados.
import type { SVGProps } from 'react'

type P = { size?: number } & SVGProps<SVGSVGElement>

function Svg({ size = 20, children, ...resto }: P) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...resto}
    >
      {children}
    </svg>
  )
}

export const IcInicio = (p: P) => <Svg {...p}><path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z" /></Svg>
export const IcInventario = (p: P) => <Svg {...p}><path d="m12 4 8 4.5-8 4.5-8-4.5zM4 12.5l8 4.5 8-4.5M4 16.5l8 4.5 8-4.5" /></Svg>
export const IcTermometro = (p: P) => <Svg {...p}><path d="M10 13.5V5a2 2 0 0 1 4 0v8.5a4 4 0 1 1-4 0z" /><path d="M12 9v6.5" /><path d="M17 6h2.5M17 9.5h2.5" /></Svg>
export const IcLibro = (p: P) => <Svg {...p}><path d="M5 4.5h10.5a2 2 0 0 1 2 2V20H7a2 2 0 0 1-2-2z" /><path d="M5 18a2 2 0 0 1 2-2h10.5M9 8.5h5M9 11.5h5" /></Svg>
export const IcOjo = (p: P) => <Svg {...p}><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="3" /></Svg>
export const IcOjoTachado = (p: P) => <Svg {...p}><path d="M4 4l16 16M10.6 6a9 9 0 0 1 1.4-.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-2.9 3.7M6.6 7.6A16 16 0 0 0 2.5 12S6 18.5 12 18.5c1.5 0 2.8-.4 4-1M9.9 9.9a3 3 0 0 0 4.2 4.2" /></Svg>
export const IcHistorial = (p: P) => <Svg {...p}><circle cx="12" cy="12" r="8" /><path d="M12 8v4l2.5 2" /></Svg>
export const IcCuarentena = (p: P) => <Svg {...p}><path d="M12 3.5 5 6v5.5c0 4.3 3 7.7 7 8.9 4-1.2 7-4.6 7-8.9V6z" /><path d="M12 9v3.5M12 15.5v.5" /></Svg>
export const IcAjustes = (p: P) => <Svg {...p}><path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><circle cx="15" cy="7" r="2" /><circle cx="9" cy="17" r="2" /></Svg>
export const IcCatalogo = (p: P) => <Svg {...p}><path d="M10.5 19.5a4.6 4.6 0 0 1-6.5-6.5l6.5-6.5a4.6 4.6 0 0 1 6.5 6.5zM7.25 9.75l7 7" /></Svg>
export const IcPanel = (p: P) => <Svg {...p}><rect x="4" y="5" width="16" height="14" rx="2" /><path d="M9.5 5v14" /></Svg>
export const IcBuscar = (p: P) => <Svg {...p}><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4-4" /></Svg>
export const IcCampana = (p: P) => <Svg {...p}><path d="M6.5 16V11a5.5 5.5 0 1 1 11 0v5l1.5 2h-14z" /><path d="M10 20.5a2 2 0 0 0 4 0" /></Svg>
export const IcSalir = (p: P) => <Svg {...p}><path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M10 16l-4-4 4-4M6 12h10" /></Svg>
export const IcBandera = (p: P) => <Svg {...p}><path d="M5 21V4M5 4.5h11.5l-2.5 4 2.5 4H5" /></Svg>
export const IcChequeo = (p: P) => <Svg {...p}><path d="m5 12.5 4.5 4.5L19 7.5" /></Svg>
export const IcMas = (p: P) => <Svg {...p}><path d="M12 5v14M5 12h14" /></Svg>
export const IcLapiz = (p: P) => <Svg {...p}><path d="M4 20h4L19 9l-4-4L4 16z" /></Svg>
export const IcCamion = (p: P) => <Svg {...p}><path d="M3 6h11v10H3zM14 9.5h3.5L21 13v3h-7" /><circle cx="7" cy="17.5" r="1.8" /><circle cx="17" cy="17.5" r="1.8" /></Svg>
export const IcEscanear = (p: P) => <Svg {...p}><path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16M7 12h10" /></Svg>
export const IcCaja = (p: P) => <Svg {...p}><path d="M20 8 12 4 4 8l8 4zM4 8v8l8 4 8-4V8M12 12v8" /></Svg>
export const IcDataMatrix = (p: P) => <Svg {...p}><rect x="4" y="4" width="6" height="6" rx="1" /><rect x="14" y="4" width="6" height="6" rx="1" /><rect x="4" y="14" width="6" height="6" rx="1" /><path d="M14 14h2v2h-2zM18 18h2v2h-2zM14 19h1M19 14h1" /></Svg>
export const IcAlerta = (p: P) => <Svg {...p}><path d="M12 4 3 19.5h18z" /><path d="M12 10v4M12 17v.3" /></Svg>
export const IcLista = (p: P) => <Svg {...p}><path d="M4 6h16M7 12h10M10 18h4" /></Svg>
export const IcCalendario = (p: P) => <Svg {...p}><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M4 10h16M9 3v4M15 3v4" /></Svg>
export const IcChevronAbajo = (p: P) => <Svg {...p}><path d="m6 9 6 6 6-6" /></Svg>
export const IcChevronDerecha = (p: P) => <Svg {...p}><path d="m9 6 6 6-6 6" /></Svg>
export const IcChevronIzquierda = (p: P) => <Svg {...p}><path d="M15 5l-7 7 7 7" /></Svg>
export const IcDocumento = (p: P) => <Svg {...p}><rect x="4" y="3.5" width="16" height="17" rx="2" /><path d="M8 8.5h8M8 12.5h8M8 16.5h4" /></Svg>
export const IcImprimir = (p: P) => <Svg {...p}><path d="M7 9V4h10v5" /><rect x="4" y="9" width="16" height="7" rx="1.5" /><path d="M7 14h10v6H7z" /></Svg>
export const IcDescargar = (p: P) => <Svg {...p}><path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 20h14" /></Svg>
export const IcCerrar = (p: P) => <Svg {...p}><path d="M6 6l12 12M18 6 6 18" /></Svg>
export const IcCamara = (p: P) => <Svg {...p}><path d="M4 8h3l2-2.5h6L17 8h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></Svg>
export const IcSubir = (p: P) => <Svg {...p}><path d="M12 16V4M7 9l5-5 5 5M5 20h14" /></Svg>
export const IcBasura = (p: P) => <Svg {...p}><path d="M5 7h14M10 11v6M14 11v6M7 7l1 12h8l1-12M9.5 7V4.5h5V7" /></Svg>
export const IcReloj = (p: P) => <Svg {...p}><path d="M7 3.5h10M7 20.5h10M8 3.5v3.2a4 4 0 0 0 1.6 3.2L12 12l2.4-2.1A4 4 0 0 0 16 6.7V3.5M8 20.5v-3.2a4 4 0 0 1 1.6-3.2L12 12l2.4 2.1a4 4 0 0 1 1.6 3.2v3.2" /></Svg>
export const IcUsuarios = (p: P) => <Svg {...p}><circle cx="9" cy="8.5" r="3" /><path d="M3.5 19c0-3 2.5-5.5 5.5-5.5s5.5 2.5 5.5 5.5M16 5.5a3 3 0 0 1 0 6M17.5 13.8c1.8.7 3 2.6 3 5.2" /></Svg>

/** Marca de FarmaControl: cuadro redondeado con la F y los cuadritos del código. */
export function Marca({ size = 32 }: { size?: number }) {
  const id = 'fcg'
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#14323A" stroke="#2F5560" strokeWidth="1.5" />
      <g transform="translate(6.4 6.4) scale(.8)">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#5FE0B4" />
            <stop offset=".55" stopColor="#1E9C7A" />
            <stop offset="1" stopColor="#2C6DB0" />
          </linearGradient>
        </defs>
        <path d="M12 16a6 6 0 0 1 6-6h18v11H23v9h11v11H23v7a6 6 0 0 1-11 0z" fill={`url(#${id})`} />
        <rect x="39" y="10" width="7" height="7" rx="1.8" fill={`url(#${id})`} />
        <rect x="49" y="10" width="5" height="5" rx="1.4" fill="#6EE7C0" opacity=".9" />
        <rect x="39" y="19" width="4" height="4" rx="1.2" fill="#6EE7C0" opacity=".6" />
        <rect x="57" y="12" width="3" height="3" rx=".8" fill="#6EE7C0" opacity=".6" />
        <rect x="37" y="30" width="6" height="6" rx="1.6" fill={`url(#${id})`} />
        <rect x="46" y="31" width="4" height="4" rx="1.2" fill="#6EE7C0" opacity=".8" />
        <rect x="53" y="32" width="3" height="3" rx=".8" fill="#6EE7C0" opacity=".5" />
      </g>
    </svg>
  )
}
