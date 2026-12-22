import { AlertTriangle, Download, ExternalLink, Eye, FileText, ImageIcon } from 'lucide-react'
import { useEffect, useState, type ReactElement } from 'react'

import {
  getStorageSignedDownloadUrl,
  getStorageSignedUrl,
  isImageDocument,
  isPdfDocument,
} from '../../lib/storage'
import { cn } from '../../lib/utils'
import { Badge } from '../ui/badge'
import { Button } from '../ui/button'
import { Dialog } from '../ui/dialog'

type FileSource = {
  bucket: string
  file_path: string
  file_name: string
  mime_type?: string
}

export function FileViewerDialog({
  source,
  title,
  description,
  buttonLabel = 'Ver',
  buttonClassName,
  canDownload = true,
  showPath = true,
  signedUrlExpiresIn,
  trigger,
}: {
  source: FileSource
  title?: string
  description?: string
  buttonLabel?: string
  buttonClassName?: string
  canDownload?: boolean
  showPath?: boolean
  signedUrlExpiresIn?: number
  trigger?: ReactElement
}) {
  const [open, setOpen] = useState(false)
  const [url, setUrl] = useState<string | null>(null)
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null)
  const [urlError, setUrlError] = useState(false)

  const isPdf = isPdfDocument(source.file_name, source.mime_type)
  const isImage = isImageDocument(source.file_name, source.mime_type)
  const canPreview = isPdf || isImage

  useEffect(() => {
    if (!open || !canPreview) return
    let active = true
    getStorageSignedUrl(source.bucket, source.file_path, signedUrlExpiresIn)
      .then((signed) => {
        if (active) setUrl(signed)
      })
      .catch(() => {
        if (active) setUrlError(true)
      })
    if (isImage) {
      getStorageSignedDownloadUrl(source.bucket, source.file_path, source.file_name, signedUrlExpiresIn)
        .then((signed) => {
          if (active) setDownloadUrl(signed)
        })
        .catch(() => {
          if (active) setDownloadUrl(null)
        })
    }
    return () => {
      active = false
      setUrl(null)
      setDownloadUrl(null)
      setUrlError(false)
    }
  }, [open, source.bucket, source.file_name, source.file_path, canPreview, isImage, signedUrlExpiresIn])

  const previewBadge = isPdf
    ? 'Vista PDF lista'
    : isImage
      ? 'Vista imagen lista'
      : 'Sin vista previa'

  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      title={title ?? source.file_name}
      description={description ?? source.file_path}
      size="xl"
      trigger={trigger ?? (
        <Button variant="secondary" size="sm" className={cn('h-8 gap-1.5', buttonClassName)}>
          <Eye className="h-4 w-4" />
          {buttonLabel}
        </Button>
      )}
    >
      <div className="grid gap-4">
        <div className="border-border bg-muted/40 flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="bg-primary/10 text-primary grid h-10 w-10 shrink-0 place-items-center rounded-full">
              {isImage ? <ImageIcon className="h-5 w-5" /> : <FileText className="h-5 w-5" />}
            </div>
            <div className="min-w-0">
              <p className="text-foreground truncate text-sm font-semibold">{source.file_name}</p>
              {showPath && <p className="text-muted-foreground truncate text-xs">{source.file_path}</p>}
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
            <Badge variant={canPreview ? 'success' : 'warning'}>{previewBadge}</Badge>
            {isImage && downloadUrl ? (
              <Button asChild variant="secondary" size="sm">
                <a href={downloadUrl} download={source.file_name}>
                  <Download className="h-4 w-4" />
                  Descargar
                </a>
              </Button>
            ) : null}
          </div>
        </div>

        {canPreview && url ? (
          isPdf ? (
            <iframe
              title={source.file_name}
              src={canDownload ? url : `${url}#toolbar=0&navpanes=0`}
              className="border-border bg-background h-[70dvh] w-full rounded-lg border"
            />
          ) : (
            <div className="border-border bg-background grid max-h-[70dvh] place-items-center overflow-auto rounded-lg border p-2">
              <img
                src={url}
                alt={source.file_name}
                className="max-h-[68dvh] w-auto object-contain"
              />
            </div>
          )
        ) : canPreview && !urlError ? (
          <div className="border-border bg-muted/30 grid place-items-center rounded-lg border border-dashed p-10 text-center">
            <p className="text-muted-foreground text-sm">Cargando vista previa…</p>
          </div>
        ) : (
          <div className="border-border bg-muted/30 grid place-items-center rounded-lg border border-dashed p-10 text-center">
            <div className="max-w-md">
              <AlertTriangle className="text-warning mx-auto h-10 w-10" />
              <h3 className="text-foreground mt-3 text-base font-semibold">
                No se puede mostrar el archivo
              </h3>
              <p className="text-muted-foreground mt-2 text-sm">
                No se pudo generar la URL firmada para este archivo.
              </p>
            </div>
          </div>
        )}

        {canDownload && url ? (
          <div className="flex flex-wrap justify-end gap-3">
            <Button asChild variant="secondary">
              <a href={url} target="_blank" rel="noreferrer">
                <ExternalLink className="h-4 w-4" />
                Abrir en otra pestaña
              </a>
            </Button>
          </div>
        ) : null}
      </div>
    </Dialog>
  )
}
