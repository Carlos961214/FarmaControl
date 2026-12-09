import { CssBaseline, ThemeProvider } from '@mui/material'
import { crearTema } from './theme'
import { useOscuro } from './utils/tema'
import App from './App'
import { AvisosProveedor } from './components/Avisos'

const temaClaro = crearTema(false)
const temaOscuro = crearTema(true)

function Raiz() {
  const oscuro = useOscuro()
  return (
    <ThemeProvider theme={oscuro ? temaOscuro : temaClaro}>
      <CssBaseline />
      <AvisosProveedor>
        <App />
      </AvisosProveedor>
    </ThemeProvider>
  )
}

export default Raiz
