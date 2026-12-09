// Iconos de la barra inferior: trazo fino y redondeado, como los de la app de Claude.
import type { ReactNode } from 'react'

function Ic({ children }: { children: ReactNode }) {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  )
}

export const BarraInicio = () => <Ic><path d="M3.5 10.5 12 3.5l8.5 7V19a1.5 1.5 0 0 1-1.5 1.5h-4v-6h-6v6H5A1.5 1.5 0 0 1 3.5 19z" /></Ic>
export const BarraEntrada = () => <Ic><path d="M12 3.5v11M7.5 10.5l4.5 4.5 4.5-4.5" /><path d="M4 14.5V18a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3.5" /></Ic>
export const BarraVender = () => <Ic><rect x="4" y="3" width="16" height="18" rx="2.5" /><path d="M8 8h8M8 12.5h2M12 12.5h2M16 12.5h0M8 16.5h2M12 16.5h2M16 16.5h0" /></Ic>
export const BarraInventario = () => (
  <Ic>
    <g transform="rotate(-10 12 12)">
      <path d="M3.5 2.5h3.2v15.5" />
      <path d="M6.7 8.5 5.2 11.5l1.5 4" />
      <path d="M6.7 18.2H21" />
      <circle cx="6.7" cy="20.4" r="1.9" />
      <circle cx="6.7" cy="20.4" r=".45" fill="currentColor" />
      <rect x="9" y="10.5" width="11" height="7.7" rx="1.1" />
      <path d="M9 12.8h11M13.6 10.5v2.3h3.2v-2.3" />
      <rect x="11" y="14.6" width="4" height="2" rx=".4" />
      <path d="M17 15h1.8M17 16.5h1.8" />
      <rect x="9.6" y="3.2" width="9.4" height="7.3" rx="1.1" />
      <path d="M9.6 5.5h9.4M12.8 3.2v2.3h3.2V3.2" />
      <path d="M12 8.2h2.4" />
    </g>
  </Ic>
)
export const BarraMas = () => <Ic><circle cx="5.5" cy="12" r="1.2" /><circle cx="12" cy="12" r="1.2" /><circle cx="18.5" cy="12" r="1.2" /></Ic>
