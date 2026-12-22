import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist/legacy/build/pdf.mjs'
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'

GlobalWorkerOptions.workerSrc = workerUrl

export async function renderPdfPreview(url: string, canvas: HTMLCanvasElement, signal: AbortSignal) {
  if (signal.aborted) return

  const loading = getDocument({ url, disableAutoFetch: true, disableStream: true })
  const cancel = () => { void loading.destroy().catch(() => undefined) }
  signal.addEventListener('abort', cancel, { once: true })

  try {
    const pdf = await loading.promise
    const page = await pdf.getPage(1)
    if (signal.aborted) return

    const original = page.getViewport({ scale: 1 })
    const viewport = page.getViewport({ scale: Math.min(640 / original.width, 360 / original.height) })
    canvas.width = Math.ceil(viewport.width)
    canvas.height = Math.ceil(viewport.height)
    await page.render({ canvas, viewport }).promise
  } finally {
    signal.removeEventListener('abort', cancel)
    if (!signal.aborted) await loading.destroy()
  }
}
