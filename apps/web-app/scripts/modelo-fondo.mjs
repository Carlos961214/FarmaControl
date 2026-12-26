// Descarga el modelo que quita el fondo de las fotos de producto (silueta, de U²-Net, Apache-2.0).
// Pesa 44 MB, por eso no se guarda en el repositorio: se baja una vez antes de compilar.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const URL_MODELO = 'https://github.com/danielgatis/rembg/releases/download/v0.0.0/silueta.onnx'
const HUELLA = '75da6c8d2f8096ec743d071951be73b4a8bc7b3e51d9a6625d63644f90ffeedb'
const carpeta = new URL('../public/modelos/', import.meta.url)
const destino = new URL('silueta.onnx', carpeta)
const huella = (b) => createHash('sha256').update(b).digest('hex')

if (!existsSync(destino) || huella(readFileSync(destino)) !== HUELLA) {
  const r = await fetch(URL_MODELO)
  if (!r.ok) throw new Error(`No se pudo descargar el modelo de fondo (${r.status}).`)
  const datos = Buffer.from(await r.arrayBuffer())
  if (huella(datos) !== HUELLA) throw new Error('El modelo descargado no es el esperado.')
  mkdirSync(carpeta, { recursive: true })
  writeFileSync(destino, datos)
}
