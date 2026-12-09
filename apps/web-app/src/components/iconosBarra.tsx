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
    <path d="M3 3.5 6.5 4.5 10.5 16.5" />
    <path d="M8.2 10.5 9.8 15M7 7.5l-1.2 3 3 5" />
    <path d="M11.5 17.2l9-2.8" />
    <circle cx="10.2" cy="19.4" r="2.2" />
    <circle cx="10.2" cy="19.4" r=".5" fill="currentColor" />
    <path d="M11.4 9.2 18 7.2l2.1 6.7-6.6 2z" />
    <path d="M14.4 11.8l1.5-.5" />
    <path d="M10 3.8l6.2-1.8 1.8 5.3" />
    <path d="M11.2 5.8l1.6-.5" />
  </Ic>
)
export const BarraMas = () => <Ic><circle cx="5.5" cy="12" r="1.2" /><circle cx="12" cy="12" r="1.2" /><circle cx="18.5" cy="12" r="1.2" /></Ic>
