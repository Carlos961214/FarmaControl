import { CssBaseline, ThemeProvider } from '@mui/material'
import { crearTema } from './theme'
import { useOscuro } from './utils/tema'
import App from './App'

const temaClaro = crearTema(false)
const temaOscuro = crearTema(true)

function Raiz() {
  const oscuro = useOscuro()
  return (
    <ThemeProvider theme={oscuro ? temaOscuro : temaClaro}>
      <CssBaseline />
      <App />
    </ThemeProvider>
  )
}

export default Raiz
