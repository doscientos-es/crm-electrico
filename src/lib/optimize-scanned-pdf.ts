import { PDFDict, PDFDocument, PDFName, PDFObjectCopier } from 'pdf-lib'
import { getDocument, GlobalWorkerOptions, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs'
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'
import { canvasToJpeg } from './optimize-document'

GlobalWorkerOptions.workerSrc = workerUrl

const dpi = 150
const catalogKeys = new Set([
  'Type', 'Pages', 'PageLayout', 'PageMode', 'ViewerPreferences', 'Lang', 'Metadata', 'Version',
])
const imageOperators = new Set<number>([
  OPS.paintImageXObject, OPS.paintInlineImageXObject, OPS.paintImageXObjectRepeat,
  OPS.paintImageMaskXObject, OPS.paintImageMaskXObjectRepeat,
])
const scanOperators = new Set<number>([
  ...imageOperators, OPS.save, OPS.restore, OPS.transform, OPS.dependency, OPS.setGState,
  OPS.paintFormXObjectBegin, OPS.paintFormXObjectEnd,
])

export async function optimizeScannedPdf(file: File, signal: AbortSignal): Promise<Blob | null> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const original = await PDFDocument.load(bytes, { updateMetadata: false, throwOnInvalidObject: true })
  const keys = original.catalog.keys()
  if (original.isEncrypted || original.getPageCount() > 16
    || keys.some((key) => !catalogKeys.has(key.decodeText()))
    || original.context.enumerateIndirectObjects().some(([, object]) =>
      object instanceof PDFDict && object.has(PDFName.of('ByteRange')))) return null

  const loading = getDocument({ data: bytes.slice(), stopAtErrors: true })
  const cancel = () => { void loading.destroy().catch(() => undefined) }
  signal.addEventListener('abort', cancel, { once: true })
  try {
    if (signal.aborted) return null
    const input = await loading.promise
    if (!input.numPages) return null
    const { metadata } = await input.getMetadata()
    if (/pdf(?:aid|uaid|xid):/i.test(metadata?.getRaw() ?? '')) return null

    const output = await PDFDocument.create({ updateMetadata: false })
    const copy = PDFObjectCopier.for(original.context, output.context)
    for (const key of keys) {
      if (key === PDFName.of('Type') || key === PDFName.of('Pages')) continue
      const value = original.catalog.get(key)
      if (value) output.catalog.set(key, copy.copy(value))
    }
    const info = original.context.trailerInfo.Info
    if (info) output.context.trailerInfo.Info = copy.copy(info)

    for (let index = 1; index <= input.numPages; index++) {
      if (signal.aborted) return null
      const page = await input.getPage(index)
      const { fnArray } = await page.getOperatorList()
      if (!fnArray.some((op) => imageOperators.has(op))
        || fnArray.some((op) => !scanOperators.has(op))
        || (await page.getAnnotations()).length) return null

      const viewport = page.getViewport({ scale: dpi / 72 })
      if (viewport.width * viewport.height > 8_000_000) return null
      const canvas = document.createElement('canvas')
      canvas.width = Math.ceil(viewport.width)
      canvas.height = Math.ceil(viewport.height)
      try {
        await page.render({ canvas, viewport }).promise
        if (signal.aborted) return null
        const jpeg = await canvasToJpeg(canvas, 0.76)
        if (!jpeg) return null
        const image = await output.embedJpg(await jpeg.arrayBuffer())
        const { width, height } = page.getViewport({ scale: 1 })
        output.addPage([width, height]).drawImage(image, { x: 0, y: 0, width, height })
      } finally {
        canvas.width = canvas.height = 0
        page.cleanup()
      }
    }

    return new Blob([new Uint8Array(await output.save())], { type: 'application/pdf' })
  } finally {
    signal.removeEventListener('abort', cancel)
    if (!signal.aborted) await loading.destroy()
  }
}
