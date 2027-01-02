import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import Raiz from './Raiz'
import { instalarTema } from './utils/tema'
import './fonts.css'
import { iniciarDiagnostico } from './utils/diagnostico'
import './design.css'
import './movil.css'
import './hoja.css'
import './movil-pro.css'
import './modern.css'
import './claude.css'
import './animaciones.css'
import './dark.css'
import './h5.css'
import './empresarial.css'
import './diseno.css'
import './escaner.css'
import './conteo.css'
import './ubicaciones.css'
import { instalarHaptica } from './utils/haptica'
import { instalarSeleccion } from './utils/seleccion'

instalarTema()
instalarHaptica()
instalarSeleccion()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Raiz />
  </StrictMode>,
)

iniciarDiagnostico()
