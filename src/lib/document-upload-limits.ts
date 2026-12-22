import type { AppRole } from '../types/database.types'

export const DOCUMENT_SIZE_WARNING = 2_000_000
export const DOCUMENT_SIZE_LIMIT = 10_000_000
export const LARGE_DOCUMENT_SIZE_LIMIT = 50_000_000

export function canUploadLargeDocument(role?: AppRole) {
  return role === 'owner' || role === 'admin'
}

export function documentUploadBucket(size: number, allowLargeFile = false) {
  if (size === 0) throw new Error('El archivo está vacío.')
  if (size > LARGE_DOCUMENT_SIZE_LIMIT) {
    throw new Error('El archivo supera el límite máximo de 50 MB.')
  }
  if (size <= DOCUMENT_SIZE_LIMIT) return 'documents'
  if (allowLargeFile) return 'documents-large'
  throw new Error('El archivo supera el límite de 10 MB.')
}

const formatSize = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 })

export function formatDocumentSize(bytes: number) {
  if (bytes >= 1_000_000) return `${formatSize.format(bytes / 1_000_000)} MB`
  if (bytes >= 1_000) return `${formatSize.format(bytes / 1_000)} kB`
  return `${bytes} B`
}
