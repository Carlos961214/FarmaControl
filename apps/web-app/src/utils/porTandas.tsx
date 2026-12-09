import { useEffect, useRef, useState, type ReactNode } from 'react'

const TANDA = 40

/**
 * Dibuja las listas largas por tandas: las primeras filas aparecen al instante y el resto se agrega
 * al acercarse al final. `clave` cambia cuando cambia la búsqueda o el filtro, y la lista vuelve a empezar.
 */
export function usePorTandas(total: number, clave: string): { limite: number; centinela: ReactNode } {
  const [estado, setEstado] = useState({ clave, limite: TANDA })
  const limite = estado.clave === clave ? estado.limite : TANDA
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el || limite >= total || typeof IntersectionObserver === 'undefined') return
    const o = new IntersectionObserver((e) => {
      if (e[0]?.isIntersecting) setEstado({ clave, limite: limite + TANDA })
    }, { rootMargin: '700px 0px' })
    o.observe(el)
    return () => o.disconnect()
  }, [limite, total, clave])

  const centinela = limite < total ? <div ref={ref} aria-hidden="true" style={{ height: 1 }} /> : null
  return { limite, centinela }
}
