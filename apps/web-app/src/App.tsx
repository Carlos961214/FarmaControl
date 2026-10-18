import { useEffect, useState } from 'react'
import { AppBar, Box, Chip, Container, Paper, Toolbar, Typography } from '@mui/material'
import LocalPharmacyIcon from '@mui/icons-material/LocalPharmacy'
import { apiGet } from './api/client'

type Health = { status: string; time: string }

export default function App() {
  const [health, setHealth] = useState<Health | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    apiGet<Health>('/health').then(setHealth).catch((e: Error) => setError(e.message))
  }, [])

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: 'grey.100' }}>
      <AppBar position="static">
        <Toolbar>
          <LocalPharmacyIcon sx={{ mr: 1 }} />
          <Typography variant="h6">FarmaControl</Typography>
        </Toolbar>
      </AppBar>
      <Container sx={{ py: 4 }}>
        <Paper sx={{ p: 3 }}>
          <Typography variant="h5" gutterBottom>
            Esqueleto del proyecto
          </Typography>
          <Typography gutterBottom>Conexión con core-service:</Typography>
          {health && <Chip color="success" label={`OK · ${health.time}`} />}
          {error && <Chip color="error" label={error} />}
          {!health && !error && <Chip label="Consultando…" />}
        </Paper>
      </Container>
    </Box>
  )
}
