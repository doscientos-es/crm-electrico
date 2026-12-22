import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight, FileText, ImageIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { FileViewerDialog } from '../../components/documents/FileViewerDialog'
import { formatDocumentSize } from '../../lib/document-upload-limits'
import { getStorageSignedUrl } from '../../lib/storage'
import { announcementsBucket, readAnnouncementAttachments } from '../../services/announcements.service'

const previewLifetime = 300

function Placeholder({ isPdf, failed = false }: { isPdf: boolean; failed?: boolean }) {
  const Icon = isPdf ? FileText : ImageIcon
  return (
    <span className="flex flex-col items-center gap-1 px-2 text-center text-xs text-muted-foreground">
      <Icon className="size-6" />
      {failed && 'Vista previa no disponible'}
    </span>
  )
}

function ImagePreview({ url }: { url: string }) {
  const [failed, setFailed] = useState(false)
  return failed ? <Placeholder isPdf={false} failed /> : (
    <img src={url} alt="" decoding="async" className="size-full object-contain" onError={() => setFailed(true)} />
  )
}

function PdfPreview({ url }: { url: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading')

  useEffect(() => {
    const target = canvas.current
    if (!target) return
    const controller = new AbortController()
    void import('./renderPdfPreview')
      .then(({ renderPdfPreview }) => renderPdfPreview(url, target, controller.signal))
      .then(() => { if (!controller.signal.aborted) setStatus('ready') })
      .catch(() => { if (!controller.signal.aborted) setStatus('failed') })
    return () => controller.abort()
  }, [url])

  return (
    <>
      {status !== 'ready' && <Placeholder isPdf failed={status === 'failed'} />}
      <canvas
        ref={canvas}
        hidden={status !== 'ready'}
        className="max-h-full max-w-full object-contain shadow-sm"
        data-preview="pdf"
      />
    </>
  )
}

export function AnnouncementAttachment({ file, filePath, postTitle, userId }: {
  file: ReturnType<typeof readAnnouncementAttachments>[number]
  filePath: string
  postTitle: string
  userId: string
}) {
  const previewArea = useRef<HTMLSpanElement>(null)
  const [visible, setVisible] = useState(() => !('IntersectionObserver' in window))
  const isPdf = file.mimeType === 'application/pdf'

  useEffect(() => {
    const target = previewArea.current
    if (visible || !target) return
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return
      setVisible(true)
      observer.disconnect()
    })
    observer.observe(target)
    return () => observer.disconnect()
  }, [visible])

  const preview = useQuery({
    queryKey: ['announcement-preview', userId, filePath],
    queryFn: () => getStorageSignedUrl(announcementsBucket, filePath, previewLifetime),
    enabled: visible,
    staleTime: (previewLifetime - 60) * 1000,
    gcTime: 60_000,
  })

  return (
    <FileViewerDialog
      source={{ bucket: announcementsBucket, file_path: filePath, file_name: file.name, mime_type: file.mimeType }}
      description={postTitle}
      showPath={false}
      signedUrlExpiresIn={previewLifetime}
      trigger={
        <button
          type="button"
          aria-label={`Abrir ${file.name}`}
          className="group focus-ring grid w-full min-w-0 cursor-pointer overflow-hidden rounded-lg border border-border bg-background text-left transition-colors hover:border-primary/50"
        >
          <span ref={previewArea} aria-hidden="true" className="grid h-36 grid-cols-1 grid-rows-1 place-items-center overflow-hidden bg-muted/60 sm:h-40">
            {preview.data ? (
              isPdf ? <PdfPreview key={preview.data} url={preview.data} /> : <ImagePreview key={preview.data} url={preview.data} />
            ) : <Placeholder isPdf={isPdf} failed={preview.isError} />}
          </span>
          <span className="flex min-w-0 items-center gap-2 border-t border-border px-3 py-2">
            <span className="min-w-0 flex-1">
              <span className="line-clamp-2 break-words text-sm font-medium">{file.name}</span>
              <span className="block text-xs text-muted-foreground">{formatDocumentSize(file.bytes)}</span>
            </span>
            <ArrowUpRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground group-hover:text-foreground" />
          </span>
        </button>
      }
    />
  )
}
