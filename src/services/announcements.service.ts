import { useInfiniteQuery } from '@tanstack/react-query'
import { z } from 'zod'
import { DOCUMENT_SIZE_LIMIT } from '../lib/document-upload-limits'
import { supabase } from '../lib/supabase'

export const announcementsBucket = 'announcements'
export const announcementsQueryKey = ['announcements'] as const
export const maxAnnouncementAttachments = 10
export const maxAnnouncementTitle = 160
export const maxAnnouncementBody = 20_000
export const announcementMimeTypes = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
} as const
type MimeType = keyof typeof announcementMimeTypes

const attachmentSchema = z.object({
  key: z.string().regex(/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(pdf|jpg|png|webp|gif|avif)$/),
  name: z.string(),
  mimeType: z.string().refine((type) => Object.hasOwn(announcementMimeTypes, type)),
  bytes: z.number().positive().max(DOCUMENT_SIZE_LIMIT),
})

export function readAnnouncementAttachments(attachments: unknown) {
  return z.array(attachmentSchema).safeParse(attachments).data ?? []
}

function getMimeType(file: File): MimeType | undefined {
  if (Object.hasOwn(announcementMimeTypes, file.type)) return file.type as MimeType
  if (file.type && file.type !== 'application/octet-stream') return undefined
  const suffix = file.name.split('.').at(-1)?.toLowerCase().replace(/^jpeg$/, 'jpg')
  return (Object.keys(announcementMimeTypes) as MimeType[]).find((type) => announcementMimeTypes[type] === suffix)
}

export function validateAnnouncementFile(file: File) {
  if (!getMimeType(file)) return `${file.name} no es un PDF ni una imagen compatible.`
  if (file.size === 0) return `${file.name} está vacío.`
  if (file.size > DOCUMENT_SIZE_LIMIT) return `${file.name} supera los 10 MB.`
}

export function useAnnouncements(userId: string) {
  const pageSize = 15
  return useInfiniteQuery({
    queryKey: [...announcementsQueryKey, userId],
    initialPageParam: 0,
    queryFn: async ({ pageParam, signal }) => {
      const { data, error } = await supabase.from('announcements').select('*')
        .order('published_at', { ascending: false }).order('id', { ascending: false })
        .range(pageParam, pageParam + pageSize - 1).abortSignal(signal)
      if (error) throw error
      return data
    },
    getNextPageParam: (lastPage, _pages, offset) => lastPage.length === pageSize ? offset + pageSize : undefined,
    refetchOnWindowFocus: true,
  })
}

export async function publishAnnouncement({
  id, authorId, title, body, files, onProgress,
}: {
  id: string
  authorId: string
  title: string
  body: string
  files: File[]
  onProgress: (completed: number) => void
}) {
  const cleanTitle = title.trim()
  const cleanBody = body.trim()
  if (!cleanTitle || cleanTitle.length > maxAnnouncementTitle || !cleanBody || cleanBody.length > maxAnnouncementBody) {
    throw new Error('Revisa el título y el contenido de la noticia.')
  }
  if (files.length > maxAnnouncementAttachments) throw new Error('Puedes adjuntar hasta 10 archivos.')
  const uploads = files.map((file) => {
    const error = validateAnnouncementFile(file)
    if (error) throw new Error(error)
    const mimeType = getMimeType(file)!
    const key = `${crypto.randomUUID()}.${announcementMimeTypes[mimeType]}`
    return { file, path: `${authorId}/${id}/${key}`, attachment: { key, name: file.name, mimeType, bytes: file.size } }
  })
  const findPublished = () => supabase.from('announcements').select('id').eq('id', id).maybeSingle()
  const previous = await findPublished()
  if (previous.error) throw new Error('No se pudo comprobar el estado de la publicación. Inténtalo de nuevo.')
  if (previous.data) return

  const bucket = supabase.storage.from(announcementsBucket)
  const stagedPaths: string[] = []
  try {
    for (const upload of uploads) {
      stagedPaths.push(upload.path)
      const { error } = await bucket.upload(upload.path, upload.file, { contentType: upload.attachment.mimeType })
      if (error) throw new Error(`No se pudo subir ${upload.file.name}. Inténtalo de nuevo.`)
      onProgress(stagedPaths.length)
    }

    const { error } = await supabase.from('announcements').insert({
      id, title: cleanTitle, body: cleanBody, attachments: uploads.map(({ attachment }) => attachment),
    })
    if (error) throw new Error('No se pudo publicar la noticia. Inténtalo de nuevo.')
  } catch (error) {
    // A lost response can mean the insert succeeded. Storage also prevents
    // cleanup from deleting any files after the post has been committed.
    const published = await findPublished()
    if (published.data) return
    if (!published.error && stagedPaths.length) await bucket.remove(stagedPaths)
    throw error
  }
}
