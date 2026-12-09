import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { CssBaseline, ThemeProvider } from '@mui/material'
import { theme } from './theme'
import App from './App'
import './design.css'
import './movil.css'
import './movil-pro.css'
import './modern.css'
import './claude.css'
import { instalarHaptica } from './utils/haptica'
import { instalarSeleccion } from './utils/seleccion'

instalarHaptica()
instalarSeleccion()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <App />
    </ThemeProvider>
  </StrictMode>,
)
