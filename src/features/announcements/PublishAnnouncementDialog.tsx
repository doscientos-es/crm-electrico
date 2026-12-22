import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus, X } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Button } from '../../components/ui/button'
import { Dialog } from '../../components/ui/dialog'
import { Field, Input, Textarea } from '../../components/ui/input'
import { formatDocumentSize } from '../../lib/document-upload-limits'
import {
  announcementMimeTypes, announcementsQueryKey, maxAnnouncementAttachments, maxAnnouncementBody,
  maxAnnouncementTitle, publishAnnouncement, validateAnnouncementFile,
} from '../../services/announcements.service'

export function PublishAnnouncementDialog({ userId }: { userId: string }) {
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [fileError, setFileError] = useState<string>()
  const [completed, setCompleted] = useState(0)
  const postId = useRef<string>(null)
  const queryClient = useQueryClient()
  const publication = useMutation({
    mutationFn: (id: string) => publishAnnouncement({ id, authorId: userId, title, body, files, onProgress: setCompleted }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: announcementsQueryKey })
      postId.current = null
      setTitle('')
      setBody('')
      setFiles([])
      setFileError(undefined)
      setOpen(false)
      toast.success('Noticia publicada')
    },
  })

  function addFiles(selected: File[]) {
    const errors: string[] = []
    const accepted = [...files]
    for (const file of selected) {
      const error = validateAnnouncementFile(file)
      if (error) {
        errors.push(error)
        continue
      }
      if (accepted.some((current) => current.name === file.name && current.size === file.size && current.lastModified === file.lastModified)) continue
      if (accepted.length === maxAnnouncementAttachments) {
        errors.push('Puedes adjuntar hasta 10 archivos.')
        break
      }
      accepted.push(file)
    }
    setFiles(accepted)
    setFileError(errors.join(' ') || undefined)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (publication.isPending || !title.trim() || !body.trim()) return
    postId.current ??= crypto.randomUUID()
    setCompleted(0)
    publication.mutate(postId.current)
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!publication.isPending) setOpen(next)
      }}
      title="Publicar noticia"
      description="La noticia aparecerá en Anuncios para todo el equipo."
      trigger={<Button size="sm"><Plus /> Publicar noticia</Button>}
    >
      <form className="grid gap-4" onSubmit={submit} aria-busy={publication.isPending}>
        <Field label="Título" required>
          <Input required maxLength={maxAnnouncementTitle} value={title} onChange={(event) => setTitle(event.target.value)} disabled={publication.isPending} />
        </Field>
        <Field label="Contenido" required>
          <Textarea required rows={7} maxLength={maxAnnouncementBody} value={body} onChange={(event) => setBody(event.target.value)} disabled={publication.isPending} />
        </Field>
        <Field label="Adjuntos" hint="PDF o imágenes. Hasta 10 archivos de 10 MB cada uno." error={fileError}>
          <Input
            type="file"
            className="h-auto cursor-pointer file:mr-3 file:font-medium"
            accept={Object.keys(announcementMimeTypes).join(',')}
            multiple
            disabled={publication.isPending}
            onChange={(event) => {
              addFiles(Array.from(event.target.files ?? []))
              event.target.value = ''
            }}
          />
        </Field>
        {files.length > 0 && (
          <ul className="divide-y divide-border rounded-md border border-border">
            {files.map((file, index) => (
              <li key={`${file.name}-${file.size}-${file.lastModified}`} className="flex items-center justify-between gap-2 pl-3">
                <span className="min-w-0 break-all text-sm">
                  {file.name} <span className="text-xs text-muted-foreground">{formatDocumentSize(file.size)}</span>
                </span>
                <Button type="button" size="icon" variant="ghost" className="shrink-0" aria-label={`Quitar ${file.name}`} disabled={publication.isPending} onClick={() => {
                  setFiles((current) => current.filter((_, position) => position !== index))
                  setFileError(undefined)
                }}>
                  <X />
                </Button>
              </li>
            ))}
          </ul>
        )}
        {publication.isError && <p role="alert" className="text-sm text-destructive">{publication.error.message}</p>}
        <div className="flex flex-wrap items-center justify-end gap-2">
          {publication.isPending && (
            <p role="status" className="mr-auto text-sm text-muted-foreground">
              {completed < files.length ? `Adjuntos subidos: ${completed} de ${files.length}` : 'Publicando noticia…'}
            </p>
          )}
          <Button type="button" variant="outline" disabled={publication.isPending} onClick={() => setOpen(false)}>Cancelar</Button>
          <Button type="submit" disabled={publication.isPending || !title.trim() || !body.trim()}>Publicar</Button>
        </div>
      </form>
    </Dialog>
  )
}
