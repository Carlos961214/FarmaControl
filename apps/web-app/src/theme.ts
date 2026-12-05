import { createTheme } from '@mui/material'

// La apariencia vive en design.css (CSS copiado de los mockups). Aquí solo quedan
// los valores que necesitan los pocos componentes de MUI que siguen en uso:
// Dialog, Menu, Snackbar y el buscador global.
export const theme = createTheme({
  palette: {
    primary: { main: '#14674A', dark: '#0F5238', contrastText: '#fff' },
    error: { main: '#B3261E' },
    background: { default: '#F2F6F5', paper: '#FFFFFF' },
    text: { primary: '#191C1B', secondary: '#6B706D' },
    divider: '#DCE6E3',
  },
  shape: { borderRadius: 12 },
  typography: {
    fontFamily: "'Geist', system-ui, sans-serif",
    fontSize: 14,
    button: { textTransform: 'none', fontWeight: 500 },
  },
  components: {
    MuiPaper: { styleOverrides: { rounded: { borderRadius: 16 } } },
    MuiDialog: { styleOverrides: { paper: { borderRadius: 22 } } },
    MuiDialogTitle: { styleOverrides: { root: { fontWeight: 600 } } },
    MuiDialogActions: { styleOverrides: { root: { padding: 16, gap: 8 } } },
  },
})
