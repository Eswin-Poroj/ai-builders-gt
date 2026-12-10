/** El navegador no pudo decodificar la imagen (HEIC, PDF renombrado, archivo roto). */
export class ImageReadError extends Error {
  constructor(message = "No se pudo leer la imagen") {
    super(message)
    this.name = "ImageReadError"
  }
}

/** Solo en el navegador: achica a `maxSide` px de lado mayor y devuelve un JPEG. */
export async function resizeImage(file: File, maxSide = 800, quality = 0.86): Promise<Blob> {
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    throw new ImageReadError()
  }
  try {
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement("canvas")
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", quality))
    if (!blob) throw new ImageReadError()
    return blob
  } finally {
    bitmap.close?.()
  }
}
