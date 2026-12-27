import { createTheme } from '@mui/material'

// La apariencia vive en design.css (CSS copiado de los mockups). Aquí solo quedan
// los valores que necesitan los pocos componentes de MUI que siguen en uso:
// Dialog, Menu, Snackbar y el buscador global.
export const crearTema = (oscuro: boolean) => createTheme({
  palette: {
    mode: oscuro ? 'dark' : 'light',
    primary: { main: oscuro ? '#2F8791' : '#1F6F78', dark: '#175A62', contrastText: '#fff' },
    error: { main: oscuro ? '#F2766E' : '#B3261E' },
    background: oscuro ? { default: '#0F191C', paper: '#172528' } : { default: '#F4F7F7', paper: '#FFFFFF' },
    text: oscuro ? { primary: '#E8F0F0', secondary: '#9DB1B4' } : { primary: '#14262A', secondary: '#526669' },
    divider: oscuro ? '#2A3D41' : '#DCE5E5',
  },
  transitions: { duration: { shortest: 90, shorter: 120, short: 140, standard: 160, complex: 200, enteringScreen: 140, leavingScreen: 70 } },
  shape: { borderRadius: 10 },
  typography: {
    fontFamily: "'Instrument Sans Variable', system-ui, sans-serif",
    fontSize: 14,
    button: { textTransform: 'none', fontWeight: 500 },
  },
  components: {
    // Sin onda al tocar (cada toque creaba nodos y animaciones extra) y sin bloquear el scroll al abrir menús: menos trabajo por toque
    MuiButtonBase: { defaultProps: { disableRipple: true } },
    MuiPopover: { defaultProps: { disableScrollLock: true, transitionDuration: { enter: 110, exit: 60 } } },
    MuiMenu: { defaultProps: { disableScrollLock: true, transitionDuration: { enter: 110, exit: 60 } } },
    // Al cerrar, todo sale casi de inmediato
    MuiDialog: { defaultProps: { transitionDuration: { enter: 140, exit: 70 } }, styleOverrides: { paper: { borderRadius: 22 } } },
    MuiCollapse: { defaultProps: { timeout: 140 } },
    MuiButton: { defaultProps: { disableElevation: true }, styleOverrides: { root: { borderRadius: 10 } } },
    MuiPaper: { styleOverrides: { rounded: { borderRadius: 16 } } },
    MuiDialogTitle: { styleOverrides: { root: { fontWeight: 600 } } },
    MuiDialogActions: { styleOverrides: { root: { padding: 16, gap: 8 } } },
  },
})

export const theme = crearTema(false)
