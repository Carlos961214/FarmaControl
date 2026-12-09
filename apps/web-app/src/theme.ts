import { createTheme } from '@mui/material'

// La apariencia vive en design.css (CSS copiado de los mockups). Aquí solo quedan
// los valores que necesitan los pocos componentes de MUI que siguen en uso:
// Dialog, Menu, Snackbar y el buscador global.
export const theme = createTheme({
  palette: {
    primary: { main: '#14674A', dark: '#0F5238', contrastText: '#fff' },
    error: { main: '#B3261E' },
    background: { default: '#F7F6F2', paper: '#FFFFFF' },
    text: { primary: '#1F1E1B', secondary: '#6F6C64' },
    divider: '#E6E3DA',
  },
  shape: { borderRadius: 12 },
  typography: {
    fontFamily: "'Geist', system-ui, sans-serif",
    fontSize: 14,
    button: { textTransform: 'none', fontWeight: 500 },
  },
  components: {
    MuiButton: { defaultProps: { disableElevation: true }, styleOverrides: { root: { borderRadius: 10 } } },
    MuiPaper: { styleOverrides: { rounded: { borderRadius: 16 } } },
    MuiDialog: { styleOverrides: { paper: { borderRadius: 22 } } },
    MuiDialogTitle: { styleOverrides: { root: { fontWeight: 600 } } },
    MuiDialogActions: { styleOverrides: { root: { padding: 16, gap: 8 } } },
  },
})
