import { useMediaQuery } from '@mui/material'

/** Celular o tablet angosta: el mismo corte de 900 px que usan el layout y movil.css. */
export function useMovil() {
  return useMediaQuery('(max-width: 900px)', { noSsr: true })
}
