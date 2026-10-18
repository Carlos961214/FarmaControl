import { createTheme } from '@mui/material'

// Tokens del diseño v3.1 (mockups FarmaControl)
export const c = {
  bg: '#F2F6F5',
  sf: '#FFFFFF',
  bd: '#DCE6E3',
  bd2: '#E9F0EE',
  tx: '#191C1B',
  mu: '#6B706D',
  fa: '#9CA09D',
  brand: '#14323A',
  brand2: '#173B44',
  pr: '#1E7A62',
  prh: '#176450',
  prs: '#E9F3EF',
  ok: '#17703F',
  okb: '#EDF6F0',
  okl: '#CFE6D8',
  wa: '#8F5B00',
  wab: '#FBF4E2',
  wal: '#EEDDB0',
  ba: '#B3261E',
  bab: '#FBEDEB',
  bal: '#F0CBC6',
  in: '#2C6DB0',
  inb: '#EDF3FA',
  inl: '#C9DBEF',
  mub: '#EEF3F1',
  thead: '#FCFCFA',
}

export const mono = "'Geist Mono', ui-monospace, monospace"

export const theme = createTheme({
  palette: {
    primary: { main: c.pr, dark: c.prh, contrastText: '#fff' },
    secondary: { main: c.brand },
    success: { main: c.ok },
    warning: { main: c.wa },
    error: { main: c.ba },
    info: { main: c.in },
    background: { default: c.bg, paper: c.sf },
    text: { primary: c.tx, secondary: c.mu },
    divider: c.bd,
  },
  shape: { borderRadius: 6 },
  typography: {
    fontFamily: "'Geist', system-ui, sans-serif",
    fontSize: 14,
    h1: { fontSize: 22, fontWeight: 600, letterSpacing: '-0.015em' },
    h2: { fontSize: 14, fontWeight: 600 },
    h3: { fontSize: 18, fontWeight: 600 },
    body2: { fontSize: 13.5 },
    caption: { fontSize: 12.5, color: c.mu },
    button: { textTransform: 'none', fontWeight: 500 },
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        body: { WebkitFontSmoothing: 'antialiased', fontVariantNumeric: 'tabular-nums' },
        a: { color: c.pr, textDecoration: 'none' },
      },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: { height: 32, borderRadius: 6, fontSize: 13, paddingInline: 12 },
        sizeLarge: { height: 38, fontSize: 13.5, paddingInline: 16 },
        sizeSmall: { height: 28, fontSize: 12.5, paddingInline: 10 },
        outlined: { borderColor: c.bd, color: c.tx, background: '#fff', '&:hover': { background: c.mub, borderColor: c.bd } },
      },
    },
    MuiPaper: { styleOverrides: { rounded: { borderRadius: 10 } } },
    MuiOutlinedInput: {
      styleOverrides: {
        root: { background: '#fff', '& fieldset': { borderColor: c.bd } },
        input: { paddingTop: 8.5, paddingBottom: 8.5 },
      },
    },
    MuiTableCell: {
      styleOverrides: {
        root: { borderBottom: `1px solid ${c.bd2}`, padding: '11px 16px', fontSize: 13.5, whiteSpace: 'nowrap' },
        head: { fontSize: 12, fontWeight: 500, color: c.mu, background: c.thead, borderBottom: `1px solid ${c.bd}`, padding: '9px 16px' },
      },
    },
    MuiTableRow: { styleOverrides: { root: { '&:last-child td': { borderBottom: 0 }, '&:hover td': { background: c.thead } } } },
    MuiDialog: { styleOverrides: { paper: { borderRadius: 12 } } },
    MuiSwitch: {
      styleOverrides: {
        switchBase: { '&.Mui-checked': { color: '#fff', '& + .MuiSwitch-track': { backgroundColor: c.pr, opacity: 1 } } },
      },
    },
  },
})
