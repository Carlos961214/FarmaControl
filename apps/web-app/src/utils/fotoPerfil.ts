/** Recorta la foto al centro, la deja cuadrada de 256 px y liviana para guardarla con la persona. */
export async function fotoPerfil(archivo: File): Promise<string> {
  const img = await createImageBitmap(archivo, { imageOrientation: 'from-image' })
  const lado = Math.min(img.width, img.height)
  const c = document.createElement('canvas')
  c.width = c.height = 256
  c.getContext('2d')!.drawImage(img, (img.width - lado) / 2, (img.height - lado) / 2, lado, lado, 0, 0, 256, 256)
  img.close()
  const webp = c.toDataURL('image/webp', 0.82)
  // Algunos navegadores no escriben WebP y devuelven PNG, que pesa mucho más
  return webp.startsWith('data:image/webp') ? webp : c.toDataURL('image/jpeg', 0.82)
}
