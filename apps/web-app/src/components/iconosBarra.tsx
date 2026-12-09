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
export const BarraInventario = () => <Ic><rect x="3.5" y="4" width="17" height="4.5" rx="1.5" /><path d="M5 8.5V18a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8.5M12 11.5v5M9.5 14h5" /></Ic>
export const BarraMas = () => <Ic><circle cx="5.5" cy="12" r="1.2" /><circle cx="12" cy="12" r="1.2" /><circle cx="18.5" cy="12" r="1.2" /></Ic>
