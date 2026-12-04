import { useEffect, useState } from 'react'
import { Box } from '@mui/material'

/**
 * Palabra que cambia cada pocos segundos con un deslizamiento suave. Todas las palabras ocupan
 * el mismo espacio (rejilla), así que el titular no salta; los lectores de pantalla solo leen la primera.
 */
export default function PalabraRotante({ palabras, cada = 2600 }: { palabras: string[]; cada?: number }) {
  const [i, setI] = useState(0)
  const n = palabras.length

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const id = window.setInterval(() => setI((x) => (x + 1) % n), cada)
    return () => window.clearInterval(id)
  }, [n, cada])

  return (
    <Box component="span" sx={{ display: 'inline-grid', verticalAlign: 'bottom', overflow: 'hidden', pb: '.12em', mb: '-.12em' }}>
      {palabras.map((p, k) => {
        const activa = k === i
        const saliendo = k === (i - 1 + n) % n
        return (
          <Box
            key={p}
            component="span"
            aria-hidden={k !== 0}
            sx={{
              gridArea: '1 / 1',
              background: 'linear-gradient(90deg, #6BF2C2 0%, #7FC3FF 100%)',
              WebkitBackgroundClip: 'text',
              backgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              color: 'transparent',
              opacity: activa ? 1 : 0,
              transform: activa ? 'none' : saliendo ? 'translateY(-70%)' : 'translateY(70%)',
              transition: 'transform .55s cubic-bezier(.2,.8,.2,1), opacity .45s',
              willChange: 'transform, opacity',
            }}
          >
            {p}
          </Box>
        )
      })}
    </Box>
  )
}
