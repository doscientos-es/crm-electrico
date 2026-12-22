import { LARGE_DOCUMENT_SIZE_LIMIT } from './document-upload-limits'

export function canvasToJpeg(canvas: HTMLCanvasElement, quality: number) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
}

async function optimizeJpeg(file: File, signal: AbortSignal) {
  // Avoid re-encoding images with APP11 provenance data or an unreadable header.
  const header = new DataView(await file.slice(0, 256_000).arrayBuffer())
  if (header.byteLength < 4 || header.getUint16(0) !== 0xffd8) return null
  for (let offset = 2; offset + 4 <= header.byteLength;) {
    const marker = header.getUint16(offset)
    if (marker === 0xffeb) return null
    if (marker === 0xffda) {
      const bitmap = await createImageBitmap(file)
      try {
        if (signal.aborted || bitmap.width * bitmap.height > 16_000_000) return null
        const canvas = document.createElement('canvas')
        canvas.width = bitmap.width
        canvas.height = bitmap.height
        const context = canvas.getContext('2d')
        if (!context) return null
        context.drawImage(bitmap, 0, 0)
        const jpeg = await canvasToJpeg(canvas, 0.8)
        canvas.width = canvas.height = 0
        return jpeg
      } finally {
        bitmap.close()
      }
    }
    const length = header.getUint16(offset + 2)
    if (marker >>> 8 !== 0xff || length < 2) return null
    offset += length + 2
  }
  return null
}

export async function optimizeDocument(file: File, signal: AbortSignal): Promise<File> {
  if (file.size < 100_000 || file.size > LARGE_DOCUMENT_SIZE_LIMIT) return file
  const mime = file.type || (/\.pdf$/i.test(file.name) ? 'application/pdf'
    : /\.jpe?g$/i.test(file.name) ? 'image/jpeg' : '')

  try {
    let optimized: Blob | null = null
    if (mime === 'image/jpeg') optimized = await optimizeJpeg(file, signal)
    if (mime === 'application/pdf') {
      const { optimizeScannedPdf } = await import('./optimize-scanned-pdf')
      if (!signal.aborted) optimized = await optimizeScannedPdf(file, signal)
    }
    if (signal.aborted || !optimized || optimized.type !== mime
      || file.size - optimized.size < Math.max(4096, file.size * 0.05)) return file

    return new File([optimized], file.name, { type: mime, lastModified: file.lastModified })
  } catch {
    // A file that cannot be optimized can still use the ordinary upload flow.
    return file
  }
}
